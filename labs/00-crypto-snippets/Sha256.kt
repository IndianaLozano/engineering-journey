import java.security.MessageDigest

fun sha256Hex(input: String): String {
    // 1. get a SHA-256 MessageDigest
    val digest = MessageDigest.getInstance("SHA-256")

    // 2. digest the input's bytes (explicit UTF-8: other systems must use the same charset)
    val hashBytes = digest.digest(input.toByteArray(Charsets.UTF_8))

    // 3. turn each byte into 2 hex chars and join them (%02x keeps the leading zero: 0x0a -> "0a")
    return hashBytes.joinToString("") { byte ->
        "%02x".format(byte)
    }
}

fun main() {
    val hash = sha256Hex("hello")
    println(hash)
    check(hash == "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824") { "wrong hash" }
    check(sha256Hex("") == "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855") { "wrong empty hash" }
    check(sha256Hex("hello") != sha256Hex("hellO")) { "avalanche: one letter must change the hash" }
    println("OK")
}

// To run it from folder: kotlinc Sha256.kt -include-runtime -d sha.jar && java -jar sha.jar