# AI labs

| File | Concept | Note |
| --- | --- | --- |
| [TinyLm.kt](TinyLm.kt) | A toy next-word model (bigram): tokenize, count, probabilities with temperature, generate | [how-llms-work.md](../../notes/ai/how-llms-work.md) |

Run:

```bash
kotlinc TinyLm.kt -include-runtime -d t.jar && java -jar t.jar
```

Output (seeded, so it is repeatable):

```
After 'a':
  passkey   0.25
  password  0.25
  selfie    0.25
  stolen    0.25

Generated (temperature 1.0):
  the user verifies identity with a selfie .
  the user logs in with a password .
  the user logs in with a password .
  the user verifies identity with a passkey .
  the user logs in with a selfie .
  the user verifies identity with a stolen password .

OK
```
