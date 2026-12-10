# CIA triad and AuthN vs AuthZ

My hand-drawn sketch:

![CIA triad and AuthN vs AuthZ, hand-drawn](img/cia-authn-authz-sketch.jpg)

## CIA triad

The three things security protects about data.

```
              Confidentiality
          (only the right people can READ it)
                    /\
                   /  \
                  /    \
                 /______\
       Integrity          Availability
 (nobody CHANGES it     (it WORKS when
   unnoticed)             you need it)
```

| Letter | How it breaks (my example) | How to defend it |
| --- | --- | --- |
| **Confidentiality** | A user's bank account information leaks | Encrypt the data and control who can access it |
| **Integrity** | Someone modifies payment information in transit | HMAC: a keyed hash (a MAC) over the message, so the receiver detects any change and knows it came from someone with the shared secret |
| **Availability** | A denial-of-service (DDoS) attack takes down the login | Rate limiting and redundancy |

## AuthN vs AuthZ

Two different questions, always in this order:

```
Request ──► [ AuthN: WHO are you? ] ──► [ AuthZ: WHAT can you do? ] ──► Resource
             password, API key,           roles, permissions,
             face + liveness              "is this YOUR account?"
             fail → 401                   fail → 403 Forbidden
```

- **AuthN (authentication):** proving identity.
- **AuthZ (authorization):** deciding whether that identity can do *this* action on *this* object.
- `401 Unauthorized` goes with AuthN: despite its name, it means *unauthenticated*. `403 Forbidden` goes with AuthZ.

## Check: changing the ID in the URL

A logged-in user changes the `id` in the URL and sees another person's account.

- **AuthN worked** (the user is logged in). **AuthZ failed:** the server never checked that the account belongs to the caller. This is an IDOR / BOLA.
- It breaks **confidentiality**: the user reads data they must not read.
- If the same bug let them *change* the data (a `PUT` or `DELETE` with someone else's ID), it would break **integrity** too.
- Fix: check ownership on every object access, and don't use guessable IDs.

## IDOR / BOLA in one example

Same bug, two names: the server returns an object just because the caller knows its ID, without checking the object belongs to them.

- **IDOR:** Insecure Direct Object Reference (the classic OWASP Web name).
- **BOLA:** Broken Object Level Authorization (OWASP API Security, #1 risk).

```
Ana (logged in) ──GET /accounts/1002──► API
                                        AuthN ✓ (Ana is logged in)
                                        AuthZ ✗ (never checks: is 1002 Ana's?)
                                        ──► returns Bruno's account  ❌
```

Ana is logged in and calls `GET /accounts/1001`, her own account. She changes the ID to `1002` and gets Bruno's balance. Authentication worked, but object-level authorization was missing, so confidentiality breaks. The fix is to check ownership on every object, ideally in the data layer: `findByIdAndOwner(id, currentUser)` instead of `findById(id)`. A forgotten check then returns 404 instead of leaking data.

Non-enumerable IDs (UUIDs) make guessing harder, but they don't replace the ownership check.

## Preventing IDOR across a whole API

How do I prevent IDOR across a whole API, instead of adding the ownership check endpoint by endpoint?

Enforce ownership in the data layer, so forgetting a check returns nothing instead of leaking data.

- **Scope queries by default:** hide raw `findById(id)` behind a caller-scoped helper (`repos.for(actor)`) or database Row-Level Security (RLS).
- **Derive the actor from auth:** use `/me/...` when possible and ignore client-supplied `userId` / `tenantId` fields.
- **Scope nested IDs too:** load referenced body IDs (like `addressId`) through the same scoped layer.
- **Centralize shared access:** when ownership isn't a column, route decisions through one `authorize(actor, action, resource)` check.
- **Catch drift in CI:** keep a two-user test (user B requests user A's ID) and lint against unscoped DB calls.

Route middleware sets who's calling; it can't replace object-level checks.

