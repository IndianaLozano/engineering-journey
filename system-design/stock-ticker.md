# Real-time stock ticker

A system design exercise: receive a stream of price updates and push them to millions of subscribers over WebSockets.

## The problem

Design a real-time stock ticker. Price updates arrive as a stream and must reach subscribers over WebSockets.

Message format:

```json
{"sym": "AAPL", "exchng": "NASDAQ", "timestamp": 1699999999, "price": 178.52}
```

| Requirement | Value |
|---|---|
| Unique symbols | ~10,000 |
| Inbound updates | ~100,000 per second |
| WebSocket subscribers | ~5 million |
| Subscriptions | Each subscriber picks which symbols to follow |
| Latency | p99 < 100 ms end to end |
| Replay | 7 days |
| Also | Serve users from a region close to them, high concurrency, high availability |

## 1. Clarifying questions (and the answers I assumed)

| Question | Assumption |
|---|---|
| Does a client need **every** tick, or the **latest** price? | The latest price is enough for a ticker UI. This allows conflation (see section 6). |
| What does "replay" mean? | (a) A client that reconnects catches up on what it missed, and (b) a chart can ask for a symbol's history in the last 7 days. |
| Does the stream already arrive ordered per symbol? | Not guaranteed. Duplicates and out-of-order messages are possible. |
| Where do users connect from? | Several regions (Americas, Europe, Asia). |
| Authentication? | Yes, a logged-in user with a token. |
| Out of scope | Trading, order books, the exchange feed handlers themselves. |

## 2. Back-of-the-envelope numbers

```
Inbound:   100,000 msg/s × ~100 bytes        ≈ 10 MB/s   → small! one machine can read it all
Storage:   100,000 × 86,400 s × 7 days       ≈ 60 billion messages
           × ~50 bytes (compressed)          ≈ 3 TB for 7 days → fine for a log + time-series DB
Per symbol: 100,000 / 10,000                 ≈ 10 updates/s on average (hot symbols: hundreds/s)
Connections: 5,000,000 / ~50,000 per node    ≈ 100 gateway nodes (+ headroom, across regions)
Fan-out:   if AAPL has 1M subscribers and updates 100 times/s
           → 100M messages/s just for AAPL   → THIS is the hard part
```

**Key insight:** ingesting 10 MB/s is easy. The hard problem is the **fan-out**: one update multiplied by millions of connections. Most of the design is about controlling that.

## 3. Architecture

```mermaid
flowchart LR
    subgraph Ingest["Ingest (one primary region)"]
        FEED[Exchange feeds] --> ING[Ingestion service<br/>validate + normalize]
        ING --> LOG[(Kafka / Kinesis<br/>topic: prices<br/>key = symbol<br/>retention 7 days)]
    end

    LOG --> LP[Latest-price writer] --> REDIS[(Redis<br/>latest price per symbol)]
    LOG --> HW[History writer] --> TSDB[(Time-series DB<br/>partition: symbol + day)]
    LOG -. replicated .-> LOGR[(Regional copy<br/>of the log)]

    subgraph Region["Each region (close to users)"]
        LOGR --> GW1[WebSocket gateway 1<br/>in-memory: symbol → connections]
        LOGR --> GW2[WebSocket gateway N]
        LB[Load balancer<br/>sticky, least connections] --> GW1
        LB --> GW2
    end

    CLIENT[Clients<br/>web / mobile] -- "wss:// (geo DNS)" --> LB
    CLIENT -- "GET /history" --> HAPI[History API] --> TSDB
    GW1 -- "snapshot on subscribe" --> REDIS
```

### The components and why each one exists

| Component | What it does | Why |
|---|---|---|
| **Ingestion service** | Validates and normalizes messages (symbol upper case, timestamp in ms, price > 0) and publishes them. | One clean format inside the system. Bad data stops at the door. |
| **Log: Kafka or Kinesis** | Durable, ordered stream. Partition key = `sym`. Retention = 7 days. Replication factor 3. | Ordering per symbol (same key → same partition). **Many independent readers** of the same data. **Replay for free** thanks to retention. |
| **Latest-price writer** | Keeps `price:{sym}` in Redis with the newest price. | A new subscriber gets the current price immediately, without waiting for the next tick. |
| **History writer** | Writes every tick to a time-series store (TimescaleDB, ClickHouse or Cassandra, partitioned by symbol + day). | Charts and "what did I miss" queries are reads by symbol and time range. |
| **WebSocket gateways** | Hold the connections. Each node keeps an in-memory map `symbol → set of connections`. Each node reads the regional stream and pushes only to the connections that follow that symbol. | The subscription lookup happens **in memory**, in microseconds. No database call per message. |
| **Load balancer + geo DNS** | Route 53 latency-based routing sends each user to the nearest region; the LB spreads connections (least connections). | "Closer to each user's region" and lower latency. |
| **History API** | REST endpoint for the last 7 days of a symbol. | Replay for charts, separate from the real-time path. |

## 4. Main flows

### 4.1 Subscribe, and get the current price immediately

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant LB as Load balancer
    participant GW as WebSocket gateway
    participant R as Redis (latest prices)

    C->>LB: wss:// connect + JWT
    LB->>GW: route to the least-loaded node
    GW->>GW: validate token
    GW-->>C: connected
    C->>GW: {"action":"subscribe","symbols":["AAPL","MSFT"]}
    GW->>GW: add connection to symbol → connections map
    GW->>R: MGET price:AAPL price:MSFT
    R-->>GW: latest prices
    GW-->>C: snapshot {"AAPL":178.52,"MSFT":402.10}
    Note over C,GW: From now on the client only receives updates
```

### 4.2 A price update reaches subscribers (the hot path)

```mermaid
sequenceDiagram
    autonumber
    participant F as Exchange feed
    participant I as Ingestion
    participant K as Kafka (key = sym)
    participant GW as Gateway (each node)
    participant C as Clients following AAPL

    F->>I: {"sym":"AAPL","price":178.52,...}
    I->>I: validate + normalize
    I->>K: publish (partition by "AAPL")
    K->>GW: consume (every gateway reads the stream)
    GW->>GW: drop if timestamp ≤ last seen for AAPL (duplicate / out of order)
    GW->>GW: look up AAPL → connections (in memory)
    GW->>GW: conflate: keep only the latest AAPL price per connection
    GW-->>C: flush every ~100 ms (batched frame)
    Note over F,C: Budget: ingest ~5 ms, log ~10 ms, gateway ~5 ms,<br/>flush window ≤ 50 ms, network ~30 ms → p99 under 100 ms
```

### 4.3 Reconnect and catch up (replay)

```mermaid
sequenceDiagram
    autonumber
    participant C as Client
    participant GW as Gateway (maybe a different node)
    participant R as Redis
    participant H as History API

    Note over C: Connection drops (deploy, network, node failure)
    C->>C: reconnect with exponential backoff + jitter
    C->>GW: connect + subscribe(same symbols, lastSeenTs)
    GW->>R: latest prices
    GW-->>C: snapshot (the UI is correct again)
    opt The chart needs the ticks it missed
        C->>H: GET /history?sym=AAPL&from=lastSeenTs
        H-->>C: missed ticks
    end
```

## 5. Decisions and trade-offs

1. **A log (Kafka/Kinesis) instead of SQS for the price stream.**
   SQS is a work queue: each message goes to **one** consumer and is deleted. Here every gateway node needs **every** update, ordering per symbol matters, and we need 7-day replay. A log gives all three: many consumer groups read the same data, order is kept per partition, and retention is the replay.
   On AWS I'd pick **Kinesis** for zero operations, or **MSK (managed Kafka)** for more throughput and ecosystem. *Honest note: my hands-on messaging is SQS/SNS; I know Kafka's model (partitions, consumer groups, offsets, retention) but haven't run it in production.*

2. **Subscriptions live in the gateway's memory, not in Redis/SQL per message.**
   Looking up "who follows AAPL" in a database for each of 100,000 messages per second adds latency and load. Each gateway only needs to know about **its own** connections, so a local `Map<symbol, Set<connection>>` is enough. If a node dies, its clients reconnect and subscribe again, so the state rebuilds itself. A user's saved watchlist can still live in a database, but that's read once at login, not on the hot path.

3. **Every gateway reads the whole stream, and filters locally.**
   10 MB/s is cheap for one node to consume, and with 10,000 symbols almost every node has someone following almost every symbol. It's the simplest correct option. *If it ever became too much* (many more symbols, or thousands of nodes), add a routing tier: gateways subscribe only to the symbols they need through a pub/sub layer (Redis Pub/Sub or NATS channel per symbol).

4. **Conflation + batching to control fan-out.**
   A human can't read 100 prices per second. Per connection, keep only the **latest** price per symbol and flush every ~100 ms in one frame. That turns "100 updates/s × 1M subscribers" into at most "10 frames/s × 1M", and it also protects the gateway from slow clients.

5. **Backpressure for slow consumers.**
   Each connection has a small bounded buffer. Because of conflation, a slow client just receives fewer, newer prices. If it can't keep up at all (buffer full for several seconds), disconnect it so it never slows down the other 50,000 connections on that node.

6. **Ordering and duplicates.**
   Partition key = symbol gives order per symbol in the log. Delivery is at-least-once, so the gateway keeps the last timestamp per symbol and drops anything older or equal. That makes processing **idempotent**.

7. **Latest price in Redis.**
   New subscribers and reconnecting clients get a correct screen instantly. A few milliseconds stale is fine, so this is an **AP** choice: availability and speed over strict consistency.

8. **Replay in two layers.**
   Kafka retention (7 days) lets us **reprocess** or rebuild any consumer (for example, a new history store). The time-series DB answers **user queries** ("AAPL since 10:00") fast. Older data can go to S3.

9. **Multi-region.**
   Ingest in one region, replicate the log to each user region (MirrorMaker / cross-region replication), and run gateways in each region. Geo DNS sends users to the closest one. If a region fails, DNS health checks move users to the next closest; clients reconnect automatically.

10. **High availability.**
    Log: replication factor 3 across availability zones. Gateways: stateless except for connections, at least N+2 nodes per region across zones, autoscaled on connection count. Deploys drain gracefully: tell clients to reconnect, in small batches, so we don't create a reconnect storm.

11. **Security.**
    `wss://` only, JWT validated on the handshake, a limit on symbols per connection and on subscribe messages per second (abuse protection).

## 6. What I'd monitor

- End-to-end latency: `now - message timestamp` measured at the gateway, p50/p99.
- Consumer lag on the log per gateway (if lag grows, latency grows).
- Connections per node, messages sent per second, slow-client disconnects.
- Ingestion errors (invalid messages rejected).

## 7. My first draft and what I changed

My first drawing: `Stream → consumers → SQS queues per ticker range (A–C, D–…) → publisher API → Redis + SQL (ticker-user relation) → SQS "to send" → consumer → WebSocket gateway → UI`.

**What was right in it**
- Separating ingestion from delivery, with consumers in between.
- Splitting the work by symbol (my A–C, D–… queues are the same idea as **partitioning by symbol**).
- A WebSocket gateway as the only component that talks to clients.
- Redis in front of SQL for the subscription data.

**What I changed and why**
| First draft | Final design | Why |
|---|---|---|
| SQS queues per ticker range | One log (Kafka/Kinesis) partitioned by symbol | SQS can't give the same message to every gateway, has no replay, and standard queues don't keep order. |
| Publisher API looks up ticker→users in Redis/SQL for each message | In-memory `symbol → connections` map inside each gateway | No database call on the hot path; keeps p99 under 100 ms. |
| Extra SQS "to send" hop + consumer before the gateway | Gateway consumes the stream directly | Every hop adds latency and something else to fail. |
| No plan for 7-day replay | Log retention + time-series DB + History API | It was an explicit requirement. |
| No plan for slow clients or bursts | Conflation, batching, bounded buffers | Fan-out is the real bottleneck at 5M subscribers. |

## 8. Follow-up questions to practice

- *"One symbol suddenly has 3 million subscribers. What breaks?"* Fan-out on the gateways, not the log. Conflation keeps it bounded; scale gateways horizontally since each node only serves its own connections.
- *"A gateway node dies. What happens?"* Its ~50,000 clients reconnect with backoff + jitter to other nodes, resubscribe, and get a snapshot from Redis. Nothing is lost on the server side.
- *"How do you deploy a new gateway version without dropping everyone?"* Rolling deploy, drain node by node, ask clients to reconnect in batches.
- *"Why not SNS?"* SNS pushes to subscribers like SQS, Lambda or HTTP, not to 5 million WebSockets, and it adds latency and cost per message. It's great for fan-out to a few services, not to millions of end users.
- *"Why not Redis Pub/Sub as the main stream?"* It's fire-and-forget: no persistence and no replay. Fine as a routing layer, not as the source of truth.
