# How an LLM works, and why it hallucinates

An LLM does one thing: it predicts the next token, then repeats.

```
"the user logs in with a"
        │
   1. TOKENIZE   → [the] [user] [logs] [in] [with] [a]
        │
   2. EMBED      → each token becomes a vector of numbers
        │          (similar words end up close: passkey ≈ password)
   3. MODEL      → billions of parameters score every possible next token:
        │          passkey 0.31 · password 0.28 · selfie 0.20 · ...
   4. SAMPLE     → pick one by probability (shaped by TEMPERATURE)
        │
   "passkey"  → appended to the text, back to step 1
```

- **Context window:** how many tokens the model can see at once. Anything outside it doesn't exist for the model.
- **Temperature:** low = it almost always picks the most likely token (predictable). High = rare tokens get a real chance (creative, more errors). Use low for code, summaries and rules; high for brainstorming.

Runnable toy version: [labs/ai/TinyLm.kt](../../labs/ai/TinyLm.kt).

## Temperature, visually

With `{logs=3, pays=1}` as the next-word counts (real output of the lab's formula):

```
              logs          pays        chance of logs
t = 0.3       ██████████    ▏           97%   ← differences exaggerated
t = 1.0       ███           █           75%   ← raw proportions
t = 3.0       ██            █           59%   ← differences flattened
```

## Why it hallucinates

The toy model was trained on four sentences:

```
the user logs in with a passkey .
the user logs in with a password .
the user verifies identity with a selfie .
the attacker logs in with a stolen password .
```

It generated a sentence that is in none of them:

```
the      → user       ✓ seen
user     → verifies   ✓ seen
verifies → identity   ✓ seen
identity → with       ✓ seen
with     → a          ✓ seen
a        → stolen     ✓ seen (borrowed from the attacker sentence)
stolen   → password   ✓ seen
password → .          ✓ seen
= "the user verifies identity with a stolen password ."   ✗ false as a whole
```

Every step was locally likely, learned from real data. But the model only asks "which word usually comes next?". It never checks whether the whole sentence is true or makes sense. Fluent output is not the same as correct output.

A real LLM looks at the whole context window, not only the last word, so it is far more coherent. The root cause is the same, though: it is trained to produce plausible text, not verified facts. When the context doesn't contain the answer, it still produces the most plausible-sounding one.

## How to reduce hallucinations

| Technique | Idea |
| --- | --- |
| Grounding (RAG) | Put the real source documents in the context and ask the model to answer only from them |
| Self-check / verification | A second pass (the same or another model) checks the answer against the input and flags claims it can't support |
| Tools | Let the model call an API or a database for facts instead of "remembering" them |
| Low temperature | Fewer rare, creative jumps when accuracy matters |
| Ask for citations or "I don't know" | Make unsupported answers visible instead of confident |
| Evals and human review | Test against known answers; keep a human in the loop for high-risk outputs |

None of these makes a model perfect. In security, identity or payments, treat model output as untrusted input: validate it like any other data.
