import kotlin.math.pow
import kotlin.random.Random

// A toy "language model": it learns which word follows which (a bigram model).
// Real LLMs do the same job (predict the next token) with billions of parameters.

val corpus = """
    the user logs in with a passkey .
    the user logs in with a password .
    the user verifies identity with a selfie .
    the attacker logs in with a stolen password .
""".trimIndent()

// 1. Tokenize: split text into tokens (real LLMs use sub-word pieces).
val tokens = corpus.split(Regex("\\s+"))

// 2. "Train": count how often each word follows each word.
val counts: Map<String, Map<String, Int>> = tokens.zipWithNext()
    .groupBy({ it.first }, { it.second })
    .mapValues { (_, next) -> next.groupingBy { it }.eachCount() }

// 3. Turn counts into probabilities, with a temperature knob.
fun nextWordProbs(word: String, temperature: Double): Map<String, Double> {
    val options = counts[word] ?: return emptyMap()
    // weight = count^(1/temperature): low temperature exaggerates differences, high flattens them
    val weights = options.mapValues { (_, c) -> c.toDouble().pow(1.0 / temperature) }
    val total = weights.values.sum()
    return weights.mapValues { it.value / total }
}

// 4. Generate: pick the next word by probability, repeat.
fun generate(start: String, temperature: Double, rnd: Random): String {
    val out = mutableListOf(start)
    while (out.last() != "." && out.size < 12) {
        val probs = nextWordProbs(out.last(), temperature)
        if (probs.isEmpty()) break
        var r = rnd.nextDouble()
        val pick = probs.entries.first { r -= it.value; r <= 0 }.key
        out += pick
    }
    return out.joinToString(" ")
}

fun main() {
    println("After 'a':")
    nextWordProbs("a", 1.0).forEach { (w, p) -> println("  %-9s %.2f".format(w, p)) }

    val rnd = Random(42)
    println("\nGenerated (temperature 1.0):")
    repeat(6) { println("  " + generate("the", 1.0, rnd)) }

    check(nextWordProbs("a", 1.0).values.sum() in 0.999..1.001) { "probabilities must sum to 1" }
    check(nextWordProbs("unknown", 1.0).isEmpty()) { "unseen word has no next words" }
    println("\nOK")
}
