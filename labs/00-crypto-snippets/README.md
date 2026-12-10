# Crypto snippets

Small, runnable Kotlin snippets, one concept per file. Each `main` ends with `check(...)` assertions and prints `OK`.

| File | Concept | Note |
| --- | --- | --- |
| [Sha256.kt](Sha256.kt) | SHA-256 of a string, as hex | [hashing.md](../../notes/crypto/hashing.md) |

Run one:

```bash
kotlinc Sha256.kt -include-runtime -d sha.jar && java -jar sha.jar
```
