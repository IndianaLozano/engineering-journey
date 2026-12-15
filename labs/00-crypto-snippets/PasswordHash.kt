import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Base64
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

// Password storage with PBKDF2-HMAC-SHA256 (built into the JDK).
// For new systems prefer Argon2id (needs a library); the idea is the same: salt + slow hash.

const val ITERATIONS = 600_000   // OWASP minimum for PBKDF2-HMAC-SHA256
const val SALT_BYTES = 16
const val KEY_BITS = 256

private val random = SecureRandom()
private val b64 = Base64.getEncoder()

private fun pbkdf2(password: String, salt: ByteArray, iterations: Int): ByteArray {
    val spec = PBEKeySpec(password.toCharArray(), salt, iterations, KEY_BITS)
    try {
        return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).encoded
    } finally {
        spec.clearPassword()
    }
}

// Stored format: "iterations:salt:hash" so parameters can be raised later.
fun hashPassword(password: String): String {
    val salt = ByteArray(SALT_BYTES).also { random.nextBytes(it) }
    val hash = pbkdf2(password, salt, ITERATIONS)
    return "$ITERATIONS:${b64.encodeToString(salt)}:${b64.encodeToString(hash)}"
}

fun verifyPassword(password: String, stored: String): Boolean {
    val (iter, saltB64, hashB64) = stored.split(":")
    val salt = Base64.getDecoder().decode(saltB64)
    val expected = Base64.getDecoder().decode(hashB64)
    val actual = pbkdf2(password, salt, iter.toInt())
    return MessageDigest.isEqual(expected, actual)   // constant-time compare
}

fun main() {
    val ana = hashPassword("123456")
    val bruno = hashPassword("123456")
    println("ana:   $ana")
    println("bruno: $bruno")

    check(ana != bruno) { "same password must give different stored values (unique salt)" }
    check(verifyPassword("123456", ana)) { "correct password must verify" }
    check(!verifyPassword("1234567", ana)) { "wrong password must fail" }

    val start = System.nanoTime()
    verifyPassword("123456", ana)
    println("one verify took %d ms".format((System.nanoTime() - start) / 1_000_000))
    println("OK")
}
