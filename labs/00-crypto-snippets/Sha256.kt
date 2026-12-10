import java.security.MessageDigest

fun sha256Hex(input: String): String {
    // 1. get a SHA-256 MessageDigest
    val digest = MessageDigest.getInstance("SHA-256")

    // 2. digest the input's bytes
    val hashBytes = digest.digest(input.toByteArray())

    // 3. turn each byte into 2 hex chars and join them
    return hashBytes.joinToString("") { byte ->
        "%02x".format(byte)
    }
}

fun main() {
    val hash = sha256Hex("hello")
    println(hash)
    check(hash == "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824") { "wrong hash" }
    println("OK")
}

// To run it from folder: kotlinc Sha256.kt -include-runtime -d sha.jar && java -jar sha.jar