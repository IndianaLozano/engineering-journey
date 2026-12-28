import * as client from 'openid-client';

export const SCOPES = 'openid profile email';

// Autenticación client_secret_basic, la opción por defecto de VU ONE.
// La librería trae su propia versión, pero codifica también guiones y puntos. Esta manda
// los identificadores comunes igual que `curl -u`, que es lo que muestra la documentación.
function secretoBasico(clientId, clientSecret) {
  const credenciales = `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`;
  const valor = `Basic ${Buffer.from(credenciales).toString('base64')}`;
  return (_servidor, _cliente, _cuerpo, headers) => headers.set('authorization', valor);
}

// Lee <issuer>/.well-known/openid-configuration. De ahí salen todos los endpoints:
// por eso en el resto del código no hay ninguna URL de VU ONE escrita a mano.
export async function descubrir({ issuer, clientId, clientSecret }) {
  const url = new URL(issuer);
  const esLocal = url.protocol === 'http:' && url.hostname === '127.0.0.1';
  return client.discovery(url, clientId, undefined, secretoBasico(clientId, clientSecret), {
    execute: [
      client.enableNonRepudiationChecks, // verifica también la firma del id_token
      ...(esLocal ? [client.allowInsecureRequests] : []), // http solo para el simulador local
    ],
  });
}

// Paso 1: preparar el login. Los tres valores aleatorios se guardan en la sesión del servidor.
export async function prepararLogin(oidc, redirectUri) {
  const pendiente = {
    codeVerifier: client.randomPKCECodeVerifier(),
    state: client.randomState(),
    nonce: client.randomNonce(),
  };
  const url = client.buildAuthorizationUrl(oidc, {
    redirect_uri: redirectUri,
    scope: SCOPES,
    state: pendiente.state, // evita que alguien te haga completar un login ajeno
    nonce: pendiente.nonce, // ata el id_token a este login
    code_challenge: await client.calculatePKCECodeChallenge(pendiente.codeVerifier),
    code_challenge_method: 'S256', // un código robado no sirve sin el verifier
  });
  return { url, pendiente };
}

// Paso 2: cambiar el código por tokens. La librería compara state y nonce,
// envía el code_verifier y valida el id_token.
export async function completarLogin(oidc, urlDeVuelta, pendiente) {
  return client.authorizationCodeGrant(oidc, urlDeVuelta, {
    pkceCodeVerifier: pendiente.codeVerifier,
    expectedState: pendiente.state,
    expectedNonce: pendiente.nonce,
    idTokenExpected: true,
  });
}

export const pedirUserinfo = (oidc, accessToken, sub) => client.fetchUserInfo(oidc, accessToken, sub);

export const renovar = (oidc, refreshToken) => client.refreshTokenGrant(oidc, refreshToken);

// Cerrar sesión en la app no alcanza: también hay que cerrarla en VU ONE.
export function urlDeLogout(oidc, idToken, volverA) {
  const servidor = oidc.serverMetadata();
  // La documentación indica /connect/logout si el discovery no publica el endpoint.
  const url = new URL(servidor.end_session_endpoint ?? `${servidor.issuer}/connect/logout`);
  url.searchParams.set('id_token_hint', idToken);
  url.searchParams.set('client_id', oidc.clientMetadata().client_id);
  url.searchParams.set('post_logout_redirect_uri', volverA);
  return url;
}
