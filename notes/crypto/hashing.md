# Hashing: what it guarantees and what it doesn't

A hash is a fingerprint of data: any input goes in, a fixed-size output comes out (SHA-256: 32 bytes = 64 hex characters).

```
"hello"  ──SHA-256──►  2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824
"hellO"  ──SHA-256──►  04a6f55face2f46be8c23f627d539827615851e10751b63ec59db6d2c706b770
            one letter changed → a completely different output (avalanche effect)
```

Runnable snippet: [labs/00-crypto-snippets/Sha256.kt](../../labs/00-crypto-snippets/Sha256.kt).

## What it guarantees

| Property | Meaning |
| --- | --- |
| Deterministic | Same input, same hash, every time |
| One-way | You can't get the input back from the hash |
| Collision-resistant | Finding two inputs with the same hash is practically impossible |
| Avalanche | A tiny change in the input changes about half the output bits |

## What it doesn't guarantee

- **Secrecy:** hashing is not encryption. There is no key and nothing to decrypt.
- **Who produced it:** anyone can compute SHA-256 of anything. An attacker who can change the data can recompute the hash too. To prove the sender, add a secret key: **HMAC** (a keyed hash).
- **Safe password storage on its own:** SHA-256 is fast, so attackers can try billions of guesses per second. Passwords need slow, salted hashes: bcrypt or Argon2.

## Bytes in, bytes out: charset and hex

A hash works on **bytes**, not on text, and returns **bytes**, not text. Two conversions sit around it:

```
"ñ" ──charset──► bytes ──SHA-256──► 32 bytes ──hex──► "024bb908..."
     (UTF-8)     c3 b1                          (%02x per byte)
```

**Charset (text → bytes).** The same text gives different bytes in different charsets, so a different hash:

| Text | Charset | Bytes | SHA-256 starts with |
| --- | --- | --- | --- |
| `ñ` | UTF-8 | `c3 b1` | `024bb908...` |
| `ñ` | ISO-8859-1 | `f1` | `d4f09e5c...` |

Plain ASCII (`hello`) gives the same bytes in both, so the bug only shows up with accents, `ñ` or emoji. When two systems compare hashes or HMAC signatures, both sides must agree on the charset: always say it explicitly (`toByteArray(Charsets.UTF_8)`).

**Hex (bytes → text).** Each byte (0 to 255) is written as exactly two hex characters (`00` to `ff`):

| Format | Byte `0x0a` | Bytes `0a 0b` together |
| --- | --- | --- |
| `%x` | `a` | `ab` (ambiguous, and the hash comes out shorter than 64 chars) |
| `%02x` | `0a` | `0a0b` (correct) |

`%02x` = **x** hexadecimal, **2** characters wide, padded with **0**. In Kotlin a `Byte` is signed (-128 to 127), but `"%02x".format(byte)` still prints `-1` as `ff`. In Java 17+, `HexFormat.of().formatHex(bytes)` does the same in one call.

## Check: a download page shows the file's SHA-256

- **It protects against:** a corrupted or incomplete download, or a file swapped on a mirror while the official page stays intact. You hash the file and compare.
- **It doesn't protect against:** an attacker who controls the whole page. They replace the file *and* publish the matching hash. A hash proves the file matches the hash, not who published it. For that you need a **signature** (the publisher signs with a private key and you verify with their public key), or a hash served from a separate trusted channel.

### The same idea, in simple terms

```
Official page says:   9f86d08...
My file gives:        9f86d08...   ✅ same → the file arrived intact
My file gives:        a3c41e7...   ❌ different → something changed

Hacked page says:     a3c41e7...   ← hash of the malware
My file gives:        a3c41e7...   ✅ "same"... but it's the malware
```

Anyone can compute a hash; no key is needed. So if the attacker controls both the file and the page, they publish the hash of their own file and everything "matches".

- **A hash detects changes.**
- **A signature also proves who made it:** the company signs with a private key only it has, and I verify with its public key. An attacker can change the file but can't sign it, so verification fails. It's the same lesson as HMAC: when there is an attacker, a hash alone isn't enough; you need a secret or a key.
