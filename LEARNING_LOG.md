# Learning log

Dated notes in my own words. Newest at the bottom.

## 2026-11-25
- Set up two GitHub accounts on one Mac: an SSH host alias per account and a per-folder git identity (includeIf).
- Why it works: SSH picks the key by Host name; git picks the identity by folder.
- Image vs container, in my words: an image is like a blueprint of an application or service, built in layers of configuration and dependencies. A container is a running instance of an image: it adds its own thin writable layer on top and is ephemeral by nature. A container can run a database, but the data should live outside it (a volume or an external database), because when the container is deleted, its data is lost.

## 2026-11-26
- Planned the first Spring Boot project (kept locally for now) to practice REST, validation, persistence and tests step by step.
- Practiced explaining past work out loud, using the STAR structure: situation, task, action, result.
- Reviewed security vocabulary I use at work, to be able to define it precisely:
  - **STRIDE**: a checklist to find threats (Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege).
  - **DREAD**: a way to rank the threats found (Damage, Reproducibility, Exploitability, Affected users, Discoverability).
  - **IDOR / BOLA**: the API returns an object just because the caller knows its ID, without checking the caller may see it. Fix: authorize every object access, and don't expose guessable IDs.
  - **HMAC**: a signature made with a shared secret over the request, so the receiver can verify who sent it and that it wasn't modified.
- Idempotency: running an operation twice has the same effect as running it once. It is what makes retries and batch re-runs safe (it's how I made a 2M-user data migration re-runnable).

## 2026-11-27 (live coding)
- **Two Sum (Java).** Brute force with two nested loops is O(n²). With a HashMap (value → index) I check, for each number, whether `target - nums[i]` was already seen: one pass, O(n) time and space. Check the complement first, then store the current number, so an element never pairs with itself. Optimization: one `get` instead of `containsKey` + `get`.
- **Group Anagrams (Java).** Anagrams have the same sorted letters, so the sorted word is the key and the value is the list of words. `Arrays.sort(char[])` sorts in place and returns nothing. Optimization: use the letter counts (26 numbers) as the key instead of sorting: O(n·k) instead of O(n·k log k).
- **Alert Using Same Key-Card 3+ Times (JavaScript).** Group times per person in a Map, convert "HH:MM" to minutes, sort numerically (`(a, b) => a - b`; the default sort compares strings), and compare each time with the one two positions earlier: if the gap is ≤ 60, that person gets an alert. O(n log n).
- Mistakes I made and fixed along the way: loop bounds (`p2 < nums.length`, not `- 1`), resetting `p2` for each `p1`, `===` in JS vs `==` for numbers in Java, Java Map method names (`containsKey`, `put`, `get`), and variables declared twice.
- Pattern across all three: for "have I seen this?" or "what belongs together?", reach for a HashMap, and think about the key.

## 2026-11-28 (Java APIs, stories, security)
- Built my interview cheatsheets (Java, live coding, concepts, stories, security...) and kept them generic so I can reuse them in any process.
- **Map methods, traced step by step.** Rule: `merge` to count or sum, `computeIfAbsent` to group.
  - `map.merge(c, 1, Integer::sum)`: if the key is missing, it puts the value (1); if it's there, it combines old + value.
  - `map.computeIfAbsent(k, key -> new ArrayList<>()).add(w)`: creates the list only if it's missing, and returns the stored list, so I can `.add` right away.
- **`Collectors.joining(", ", "[", "]")`** = (between, start, end). It only works inside `.collect()` on a stream of Strings, so I need `.map(Emp::name)` first. Mistake I made: I thought I could call it on the list; `List` has no `joining`. Shortcut for a list of Strings: `String.join(", ", list)`.
- **Comparator chains** are built left to right: `comparingDouble(Emp::salary).reversed().thenComparing(Emp::name)` = salary high to low, then name A to Z. Trap: putting `.reversed()` at the end flips the tie-breaker too.
- Prepared stories: an incident (New Relic alert + circuit breaker), a time the AI was wrong (idempotency key; a timeout means "pending", not "failed"), mentoring, and my answers for salary and "why this company".
- **Securing calls between companies, in layers:** TLS/mTLS (I'm studying it, not production experience), partner credentials through Kong, HMAC-SHA256 signing with a constant-time compare, replay protection (timestamp + nonce + idempotency key), authorization on every object (IDOR), secret rotation, and OpenAPI contracts + New Relic alerts.
- Being honest about Kafka: I haven't used it for real. My hands-on messaging is AWS SQS/SNS; Kafka I only know as concepts.
- How I felt: at one point I doubted I could pass. What I realised: it's a fluency gap from coding with AI every day, not a lack of ability. Practice brings it back.

## 2026-11-30 (JVM and concurrency)
- **Class loading.** Classes load lazily, the first time they're used. Three loaders: Bootstrap (core JDK: `String`, `HashMap`), Platform (extra JDK modules like `java.sql`) and Application (my code and jars). Parent delegation: each loader asks its parent first ("always ask the boss first"), so the real `java.lang.String` always wins and nobody can replace core classes.
- **Load, Link, Initialize** = "find it, check it, run the statics". Statics belong to the class, not to each object: static fields (one shared copy) and `static { }` blocks, run once at first use.
- `ClassNotFoundException` = asked for a class by name and it isn't there (missing jar). `NoClassDefFoundError` = it was there at compile time, missing at runtime or its static block crashed.
- **Race condition.** `count++` is read, add, write, so two threads can lose an update. My demo: 4 threads x 100,000 gave 398,924 instead of 400,000.
- Fixes: `synchronized` (one key, returned automatically), `ReentrantLock` (key with a timer, `tryLock`; unlock in `finally`), `AtomicInteger` (no lock, CAS).
- **CAS** (compare-and-swap): "change it only if nobody touched it; otherwise read again and retry".
- **Thread pool**: a few threads created once, reused, taking tasks from a queue. Bound the queue. A pool doesn't fix a race; it creates the concurrency.
- A Spring `@Service` is a singleton and **Tomcat** (the web server inside Spring Boot) runs each request on one of its threads, so a field like `requestsToday++` is shared by many threads. Fix: `AtomicInteger`; with several instances, a shared counter such as Redis `INCR` (add 1 to a key, atomically, on the Redis server).

## 2026-12-01 (live coding: log summary)
- Exercise from a real senior Java interview: one String of log lines, return the number of ERROR lines plus the earliest and latest timestamp.
- I asked the edge cases first: no ERROR lines (count 0, timestamps still from all lines), one line (earliest = latest), empty input (0 and nulls).
- My solution: `logs.lines()`, `split("\\s+", 3)`, `Instant.parse`, keep min/max with `isBefore` / `isAfter`, `"ERROR".equalsIgnoreCase(level)`, skip broken lines with try/catch. One pass, O(n), no sorting.
- Mistakes I fixed: a missing `;` after an import, a record declared with `;` instead of `{}`, a record created without `new`, and two public types in one file (only one public top-level type per file).
- Mixed-up idea I corrected: earliest/latest come from ALL lines, not only ERROR lines. And it's `split("\\n")` with a backslash, not `"/n"`.

## 2026-12-02 (system design: real-time stock ticker)
- Interview exercise: 100,000 price updates per second, 5 million WebSocket subscribers, p99 under 100 ms, 7-day replay. Write-up with diagrams: [system-design/stock-ticker.md](system-design/stock-ticker.md).
- Big lesson: ingesting 10 MB/s is easy; the hard part is the **fan-out** (one update × millions of connections). Control it with conflation (only the latest price per symbol) and batching (flush every ~100 ms).
- SQS was the wrong tool here: a queue gives each message to ONE consumer and deletes it. I needed every gateway to read every update, in order per symbol, with replay. That's a **log** (Kafka/Kinesis) partitioned by symbol, with 7-day retention.
- Keep subscriptions in the gateway's memory (`symbol → connections`), not a database lookup per message.
- What I got right in my first draft: splitting work by symbol, consumers between ingestion and delivery, and a WebSocket gateway as the only thing clients talk to.

## 2026-12-10 (security: CIA triad, AuthN vs AuthZ)
- **Learned:** the CIA triad is what security protects: Confidentiality (only the right people can read it), Integrity (nobody changes it unnoticed), Availability (it works when you need it). AuthN asks "who are you?" and AuthZ asks "what can you do?", always in that order. Note: [notes/security/cia-authn-authz.md](notes/security/cia-authn-authz.md).
- **Built:** a hand-drawn sketch of both diagrams, with one example per letter (leaked bank data, payment data modified in transit, DDoS on the login).
- **HMAC** is a keyed hash (a MAC): it proves integrity and that the sender holds the shared secret.
- **Status codes:** `401 Unauthorized` = AuthN failed (it really means unauthenticated); `403 Forbidden` = AuthZ failed.
- **Check I answered:** a logged-in user who changes the ID in the URL and sees another account is an AuthZ failure (IDOR) that breaks confidentiality; if they could also change the data, it breaks integrity too.
- **Going further:** to prevent IDOR across a whole API, enforce ownership in the data layer (scoped repositories or RLS, actor taken from auth, one `authorize(actor, action, resource)` check, a two-user test in CI). Details in the note.
- **Tomorrow:** what does a hash guarantee, and what doesn't it?

## 2026-12-10 (crypto: hashing)
- **Learned:** a hash is a one-way, deterministic fingerprint of bytes. It guarantees integrity against accidental changes, not secrecy and not who produced it (that needs HMAC or a signature). Fast hashes like SHA-256 are wrong for passwords. Note: [notes/crypto/hashing.md](notes/crypto/hashing.md).
- **Built:** [labs/00-crypto-snippets/Sha256.kt](labs/00-crypto-snippets/Sha256.kt): SHA-256 as hex with `MessageDigest`, with checks for "hello", the empty string and the avalanche effect.
- **Key details:** text becomes bytes through a charset (`ñ` is `c3 b1` in UTF-8 and `f1` in ISO-8859-1, so the hashes differ): always use UTF-8 explicitly. `%02x` writes each byte as two hex characters, keeping the leading zero. `MessageDigest` isn't thread-safe: one instance per call.
- **Check I answered:** a hash on a download page catches corrupted or swapped files, but not an attacker who controls the page and replaces both; that needs a signature.
- **Tomorrow:** install Kotlin tooling and rewrite Two Sum in Kotlin.

## 2026-12-14 (AI: how an LLM works; Kotlin collections)
- **Learned:** an LLM predicts the next token in a loop: tokenize, embed, score, sample. Temperature controls how adventurous the sampling is. Hallucinations come from optimizing for plausible text, not verified facts. Note: [notes/ai/how-llms-work.md](notes/ai/how-llms-work.md).
- **Built:** [labs/ai/TinyLm.kt](labs/ai/TinyLm.kt), a toy bigram model in Kotlin that generated a fluent but false sentence from true training data.
- **Kotlin collections:** `groupBy { key }` gives buckets (`Map<K, List<V>>`), `groupingBy { key }.eachCount()` gives counts (`Map<K, Int>`), `mapValues` keeps the keys and transforms the values. Failed logins per user: `logins.filter { !it.ok }.groupingBy { it.user }.eachCount()`.
- **Going further:** ways to reduce hallucinations: grounding (RAG), a self-check pass against the input, tools for facts, low temperature, citations, evals and human review.
- **Tomorrow:** embeddings: how "similar meaning" becomes "close vectors".

## 2026-12-15 (crypto: password storage)
- **Learned:** passwords need a unique random salt and a deliberately slow hash (Argon2id, bcrypt or PBKDF2), never a fast one like SHA-256. The salt kills precomputed tables and forces the attacker to crack each user separately. Note: [notes/crypto/password-storage.md](notes/crypto/password-storage.md).
- **Built:** [labs/00-crypto-snippets/PasswordHash.kt](labs/00-crypto-snippets/PasswordHash.kt): PBKDF2-HMAC-SHA256 with a 16-byte salt and 600,000 iterations, stored as `iterations:salt:hash`, verified with a constant-time compare (~120 ms per verify).
- **Key details:** Argon2id is memory-hard, which makes GPU attacks expensive; bcrypt uses only the first 72 bytes; FIPS environments require PBKDF2.
- **Trade-off:** lowering the work factor to speed up login makes offline cracking proportionally faster. Measure first, then tune within safe ranges.
- **Tomorrow:** HMAC for webhooks (start of the HMAC lab).

## 2026-12-28 (identity: login with OpenID Connect)
- **Learned:** in the authorization code flow with PKCE, the app never sees the password: it redirects to an identity server, gets a one-time code and exchanges it for tokens. `state`, `nonce` and `code_verifier` each stop a different attack. Note: [notes/identity/oidc-login.md](notes/identity/oidc-login.md).
- **Built (with Claude):** [labs/01-oidc-login](labs/01-oidc-login), a Node.js app with login, a protected API, token refresh and logout, plus a local simulator of the parts of VU ONE it uses. Tested against the simulator only, not a real tenant.
- **Key details:** decoding a JWT is not verifying it; tokens stay on the server and the browser only gets a session cookie; logout must also end the identity server's session.
- **Links to earlier notes:** 401 vs 403 again, now with tokens: an altered token is `401`, a valid service token on a people-only endpoint is `403`.
- **Next:** write a test for `GET /api/negocio` (only tokens with `active_scope` = `BUSINESS`), then the endpoint; after that, add the missing `aud` check to the API.

## Next
- Valid Palindrome (two pointers), then Top K Frequent Elements.
- Push the Spring Boot project and write up what each layer does.
- Docker: write a Dockerfile for it and explain each line.
