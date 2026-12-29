# OIDC login lab (VU ONE)

A small Node.js app that delegates login with OAuth 2.0 and OpenID Connect: authorization code flow with PKCE. It comes with a local identity server simulator, so it runs without an account anywhere. Code comments and screens are in Spanish.

Concept note: [oidc-login.md](../../notes/identity/oidc-login.md)

## Run it with the simulator

Needs Node.js 22 or later.

```bash
npm ci
npm run practica
```

Open `http://127.0.0.1:3000` (not `localhost`: the cookie and the registered redirect URI depend on the address) and log in with the simulator's test user, `ana@ejemplo.test` / `practica123`. Then try the panel's three buttons: call the API, renew the token, log out.

Tests: `npm test`.

## Files

| File | What it does |
| --- | --- |
| [`src/oidc.js`](src/oidc.js) | The protocol: discovery, PKCE, code exchange, refresh, logout |
| [`src/app.js`](src/app.js) | Web routes and the session |
| [`src/api.js`](src/api.js) | A protected API that validates the `access_token` |
| [`src/config.js`](src/config.js) | Reads and validates `.env` |
| [`src/vistas.js`](src/vistas.js) | The HTML |
| [`simulador/`](simulador) | Local identity server built on `oidc-provider`, for practice only |
| [`test/`](test) | End-to-end tests of the login, plus the failure cases |

## Service token: 401 vs 403

With the app running, in another bash terminal (uses `jq`):

```bash
TOKEN=$(curl -s -X POST http://127.0.0.1:4000/middleware/oauth2/token \
  -u practica-servidor:secreto-servidor-solo-local \
  -d "grant_type=client_credentials&scope=role_admin" | jq -r .access_token)

curl -i http://127.0.0.1:3000/api/perfil                                    # 401: no token
curl -i http://127.0.0.1:3000/api/perfil -H "Authorization: Bearer $TOKEN"  # 403: valid token, but no person behind it
```

## Connect a real tenant

1. Create an OAuth client with redirect URI `http://127.0.0.1:3000/callback` and post-logout URI `http://127.0.0.1:3000/`.
2. Copy `.env.example` to `.env` and fill in the three values. `.env` holds a secret and is git-ignored: never commit it.
3. Run `npm start`.

## What is tested and what isn't

- Tested against the local simulator only, **not against a real VU ONE tenant**. The simulator copies the routes and claims in the [public documentation](https://docs.vu-one.com/vu-one/desarrolladores/autenticacion.md).
- This is practice material, not an official VU product, and it contains no VU code. The client secrets in `simulador/` are made up and only work locally.
- Not for production: sessions live in memory, everything runs over local HTTP, and the API doesn't check the token's `aud` (audience) yet.
