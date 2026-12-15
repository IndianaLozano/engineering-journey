# Password storage: salt + slow hash

Never store passwords with a fast hash like SHA-256: it's fast, and the same password always gives the same hash. An attacker who steals the database can use precomputed tables and crack many accounts at once.

## The problem with SHA-256

```
ana   "123456" ──SHA-256──► 8d969eef6ecad3c2...
bruno "123456" ──SHA-256──► 8d969eef6ecad3c2...   ← identical: crack once, get both
```

- **Same input, same output:** precomputed tables of common passwords turn cracking into a lookup.
- **Too fast:** a single CPU thread runs ~94,000 SHA-256 guesses per second in my test; GPUs run billions.

## The fix

```
password + random salt (unique per user)
        │
        ▼
  SLOW hash (Argon2id / bcrypt / PBKDF2), tuned to ~100-300 ms
        │
        ▼
  store: parameters + salt + hash        (the salt is not secret)
```

- **Salt** (in Spanish, *sal*): random bytes per user, stored next to the hash. Precomputed tables stop matching, and each guess now works against one user only.
- **Work factor:** iterations or memory cost, so every guess is expensive. ~120 ms per verify in my test is invisible at login and a wall for an attacker.
- **Constant-time comparison** (`MessageDigest.isEqual`) when checking the hash, so timing doesn't leak how many bytes matched.
- **Store the parameters** with the hash (`600000:salt:hash`), so the work factor can be raised later and old hashes upgraded at the next login.

## Choosing the algorithm

```
PBKDF2     password+salt ──► HMAC ──► HMAC ──► ... ×600,000 ──► hash
           expensive: CPU time · weak spot: cheap to parallelize on GPUs

bcrypt     password+salt ──► expensive key setup, 2^cost times ──► hash
           expensive: CPU time (+4 KB memory) · uses only the first 72 bytes

Argon2id   password+salt ──► fill a big memory block (19-64 MB), mix it in passes ──► hash
           expensive: CPU time + memory ("memory-hard") · GPUs lack memory per core
```

| Algorithm | Makes expensive | Pick it when |
| --- | --- | --- |
| Argon2id | time + memory | Default for new systems |
| bcrypt | time | It's already in the stack (Spring Security, Node) |
| PBKDF2 | time | It must be built into the JDK, or FIPS compliance requires it |

**FIPS** (Federal Information Processing Standards): US government crypto standards. FIPS-approved environments use PBKDF2, since Argon2 isn't approved.

Runnable lab: [labs/00-crypto-snippets/PasswordHash.kt](../../labs/00-crypto-snippets/PasswordHash.kt). PBKDF2 with a 16-byte salt, 600,000 iterations, a stored format that includes the parameters, and a constant-time verify.

## Trade-off: "login is slow, lower the work factor?"

Don't. The slowness is the protection if the database leaks: going from 200 ms to 1 ms makes cracking 200 times faster for every user, to save 0.2 s once per session. Measure first (the network, the database or extra calls are often the real cause). If hashing really is the bottleneck, tune within OWASP's safe ranges, run it off the request thread, and rate-limit login so nobody can overload the server on purpose.
