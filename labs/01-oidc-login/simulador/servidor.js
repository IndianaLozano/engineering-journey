// Simulador local de las partes de VU ONE que usa esta práctica.
// Copia las rutas y los claims de la documentación pública; no contiene código de VU.
// El protocolo lo implementa oidc-provider, un servidor OpenID Connect de código abierto.
import { randomUUID } from 'node:crypto';
import express from 'express';
import { createLocalJWKSet, exportJWK, generateKeyPair, jwtVerify } from 'jose';
import { Provider } from 'oidc-provider';
import { paginaIngresoSimulado } from '../src/vistas.js';

export const PERSONA = { email: 'ana@ejemplo.test', clave: 'practica123' };
export const CLIENTE_WEB = { id: 'practica-web', secreto: 'secreto-web-solo-local' };
export const CLIENTE_SERVIDOR = { id: 'practica-servidor', secreto: 'secreto-servidor-solo-local' };

const TENANT = 'simulador-local-0001';
const NEGOCIO = randomUUID();
const IDENTIDAD = randomUUID();
const CUENTA = randomUUID();

export async function crearSimulador({ puerto, appUrl }) {
  const raiz = `http://127.0.0.1:${puerto}`;
  const issuer = `${raiz}/middleware`;
  const { privateKey, publicKey } = await generateKeyPair('RS256', { extractable: true });
  const datosClave = { kid: 'clave-1', alg: 'RS256', use: 'sig' };
  const publicas = createLocalJWKSet({ keys: [{ ...(await exportJWK(publicKey)), ...datosClave }] });

  const provider = new Provider(issuer, {
    clients: [
      {
        client_id: CLIENTE_WEB.id,
        client_secret: CLIENTE_WEB.secreto,
        redirect_uris: [`${appUrl}/callback`],
        post_logout_redirect_uris: [`${appUrl}/`],
        grant_types: ['authorization_code', 'refresh_token'],
        response_types: ['code'],
      },
      {
        client_id: CLIENTE_SERVIDOR.id,
        client_secret: CLIENTE_SERVIDOR.secreto,
        redirect_uris: [],
        grant_types: ['client_credentials'],
        response_types: [],
        scope: 'role_admin',
      },
    ],
    jwks: { keys: [{ ...(await exportJWK(privateKey)), ...datosClave }] },
    cookies: { keys: [randomUUID()] },
    scopes: ['openid', 'profile', 'email', 'role_admin'],
    claims: { openid: ['sub'], profile: ['given_name'], email: ['email'] },
    routes: {
      authorization: '/oauth2/authorize',
      token: '/oauth2/token',
      jwks: '/oauth2/jwks',
      end_session: '/connect/logout',
    },
    discovery: { userinfo_endpoint: `${issuer}/userinfo` },
    pkce: { required: () => true },
    // Los valores por defecto que informa la documentación de VU ONE.
    ttl: {
      AuthorizationCode: 60,
      AccessToken: 3600,
      ClientCredentials: 3600,
      RefreshToken: 86400,
      IdToken: 3600,
      Interaction: 600,
      Session: 86400,
      Grant: 86400,
    },
    issueRefreshToken: async (_ctx, cliente) => cliente.grantTypeAllowed('refresh_token'),
    findAccount: async (_ctx, sub) => ({ accountId: sub, claims: async () => ({ sub }) }),
    extraTokenClaims: async (_ctx, token) => ({
      tenant_id: TENANT,
      active_scope: token.kind === 'AccessToken' ? 'BUSINESS' : 'TENANT',
      ...(token.kind === 'AccessToken' && { business_id: NEGOCIO, identity_id: IDENTIDAD, account_id: CUENTA }),
    }),
    // Sin pantalla de consentimiento: la app es "propia".
    loadExistingGrant: async (ctx) => {
      const { client, session, params } = ctx.oidc;
      const grant = new provider.Grant({ clientId: client.clientId, accountId: session.accountId });
      grant.addOIDCScope(params.scope);
      grant.addResourceScope(issuer, params.scope);
      await grant.save();
      return grant;
    },
    interactions: { url: (_ctx, interaccion) => `/ingreso/${interaccion.uid}` },
    features: {
      devInteractions: { enabled: false },
      userinfo: { enabled: false }, // la ruta está más abajo
      clientCredentials: { enabled: true },
      resourceIndicators: {
        enabled: true,
        defaultResource: async () => issuer,
        useGrantedResource: async () => true,
        getResourceServerInfo: async () => ({
          scope: 'openid profile email role_admin',
          accessTokenFormat: 'jwt',
          jwt: { sign: { alg: 'RS256' } },
        }),
      },
      rpInitiatedLogout: {
        enabled: true,
        logoutSource: async (ctx, form) => {
          ctx.body = `<!doctype html><title>Cerrando sesión</title>${form}
<button form="op.logoutForm" name="logout" value="yes">Cerrar la sesión del simulador</button>
<script>document.querySelector('button').click()</script>`;
        },
      },
    },
  });
  provider.on('server_error', (_ctx, error) => console.error('[simulador]', error));

  const app = express();
  app.disable('x-powered-by');

  const ingreso = (uid, error) =>
    paginaIngresoSimulado({ accion: `/ingreso/${uid}`, error, usuario: PERSONA.email, clave: PERSONA.clave });

  app.get('/ingreso/:uid', async (req, res) => {
    const { uid } = await provider.interactionDetails(req, res);
    res.send(ingreso(uid));
  });

  app.post('/ingreso/:uid', express.urlencoded({ extended: false }), async (req, res) => {
    const { uid } = await provider.interactionDetails(req, res);
    if (req.body?.email !== PERSONA.email || req.body?.clave !== PERSONA.clave) {
      return res.status(401).send(ingreso(uid, 'El e-mail o la contraseña no coinciden.'));
    }
    await provider.interactionFinished(req, res, { login: { accountId: CUENTA } });
  });

  const conToken = async (req, res, next) => {
    try {
      const token = req.get('authorization')?.replace(/^Bearer /i, '') ?? '';
      req.token = (await jwtVerify(token, publicas, { issuer })).payload;
    } catch {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid JWT token' });
    }
    next();
  };

  app.get('/middleware/userinfo', conToken, (req, res) => {
    const scopes = String(req.token.scope).split(' ');
    res.json({
      sub: req.token.sub,
      active_scope: 'BUSINESS',
      business_id: NEGOCIO,
      login_slug: 'default',
      identity_id: IDENTIDAD,
      account_type: 'CUSTOMER',
      account_state: 'ACTIVE',
      is_tenant_admin: false,
      ...(scopes.includes('profile') && { given_name: 'Ana', family_name: 'Ejemplo' }),
      ...(scopes.includes('email') && { email: PERSONA.email }),
    });
  });

  // Lo mínimo para repetir el inicio rápido de la documentación con curl.
  app.get('/middleware/api/v1/identities', conToken, (req, res) => {
    if (!String(req.token.scope).split(' ').includes('role_admin')) return res.status(403).json({ error: 'Forbidden' });
    res.json({
      currentPage: 1,
      pageSize: 10,
      totalElements: 1,
      totalPages: 1,
      content: [{ id: IDENTIDAD, name: 'Ana Ejemplo', identityType: 'PERSON' }],
    });
  });

  app.use('/middleware', provider.callback());
  return { app, issuer };
}
