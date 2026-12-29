# Login with OpenID Connect: authorization code + PKCE

The app never sees the password. It sends the person to an identity server, gets back a one-time code, and exchanges that code for tokens.

- **OAuth 2.0** is about access: it lets an app call an API with an `access_token`.
- **OpenID Connect (OIDC)** adds identity on top: an `id_token` that proves who logged in.

## The flow

```
Browser                 App (server)                 Identity server
   │                        │ ── 1. discovery ───────────► │  endpoints + public keys
   │ ── GET /login ───────► │                              │
   │ ◄─ 2. redirect ─────── │  state, nonce, code_challenge│
   │ ── 3. the person logs in on the identity server ────► │
   │ ◄─ 4. redirect to /callback with code + state ─────── │
   │ ── /callback ────────► │                              │
   │                        │ ── 5. code + code_verifier ► │
   │                        │ ◄─ tokens ────────────────── │
   │ ◄─ session cookie ──── │
                            │ ── 6. access_token ──► API (checks signature, issuer, expiry)
```

## Each random value stops a different attack

| Value | What it stops |
| --- | --- |
| `state` | Someone making me complete a login I didn't start |
| `nonce` | Reusing an `id_token` from another login |
| `code_verifier` (PKCE) | Using a stolen code: the thief doesn't have the original value, only its hash travelled in the URL |

## Three tokens, three jobs

| Token | Used for | Who reads it |
| --- | --- | --- |
| `id_token` | Proving the person logged in | The app |
| `access_token` | Calling an API | The API |
| `refresh_token` | Getting a new `access_token` without another login | The identity server |

## Details that matter

- **Decoding is not verifying.** Anyone can read or write a JWT's claims. Only checking the signature with the server's public key makes them trustworthy.
- **Tokens stay on the server.** The browser only gets an `HttpOnly` cookie with the session ID, so a script on the page can't read the tokens.
- **New session ID after login**, to prevent session fixation.
- **Logout has two halves:** closing the app's session isn't enough, the identity server's session has to end too.
- **401 vs 403 with tokens:** no token or an altered one is `401`. A valid service token (`client_credentials`) on an endpoint meant for people is `403`: the API knows who is calling, and the answer is no.
- **Identity vs account** (VU ONE's model): the identity is the person, the account is how they get in. One identity can have several accounts.

Runnable lab: [labs/01-oidc-login](../../labs/01-oidc-login).

## Questions to answer next

- Why is the answer `403` and not `401` when a service token calls `/api/perfil`?
- Which line rejects a callback with a changed `state`?
- What could go wrong if an API accepts a token issued for a different API (no `aud` check)?
