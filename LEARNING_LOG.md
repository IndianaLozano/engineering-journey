# Learning log

Dated notes in my own words. Newest at the bottom.

## 2026-11-25
- Set up two GitHub accounts on one Mac: an SSH host alias per account and a per-folder git identity (includeIf).
- Why it works: SSH picks the key by Host name; git picks the identity by folder.
- Image vs container, in my words: an image is a read-only template: your app, its dependencies and its configuration, built in layers. A container is a running instance of that image, with its own thin writable layer on top. It's like a class and an object: from one image you can run many containers.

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

## Next
- Valid Palindrome (two pointers), then Top K Frequent Elements.
- Push the Spring Boot project and write up what each layer does.
- Docker: write a Dockerfile for it and explain each line.
