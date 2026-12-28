import { randomBytes } from 'node:crypto';
import express from 'express';
import session from 'express-session';
import { decodeJwt } from 'jose';
import { crearApi } from './api.js';
import { completarLogin, descubrir, pedirUserinfo, prepararLogin, renovar, SCOPES, urlDeLogout } from './oidc.js';
import { paginaError, paginaInicio, paginaPanel } from './vistas.js';

export async function crearApp(config) {
  const oidc = await descubrir(config);
  const servidor = oidc.serverMetadata();
  const redirectUri = `${config.baseUrl}/callback`;

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
    next();
  });
  app.use('/api', crearApi({ issuer: servidor.issuer, jwksUri: servidor.jwks_uri }));

  // Los tokens quedan en el servidor. El navegador solo recibe una cookie con el id de sesión.
  // La sesión vive en memoria: sirve para practicar, no para producción.
  app.use(
    session({
      name: 'practica.sid',
      secret: randomBytes(32).toString('hex'),
      resave: false,
      saveUninitialized: false,
      cookie: { httpOnly: true, sameSite: 'lax' }, // en producción, con HTTPS, sumá secure: true
    }),
  );

  app.get('/', (req, res) => {
    if (req.session.usuario) return res.redirect('/panel');
    res.send(paginaInicio({ issuer: servidor.issuer }));
  });

  app.get('/login', async (req, res) => {
    const { url, pendiente } = await prepararLogin(oidc, redirectUri);
    req.session.pendiente = pendiente;
    await guardar(req);
    res.redirect(url.href);
  });

  app.get('/callback', async (req, res) => {
    const { pendiente } = req.session;
    delete req.session.pendiente; // cada intento de login se usa una sola vez
    if (!pendiente) {
      return res.status(400).send(paginaError('No hay un login en curso', 'Empezá de nuevo desde el inicio.'));
    }

    const tokens = await completarLogin(oidc, new URL(req.originalUrl, config.baseUrl), pendiente);
    const idClaims = tokens.claims();
    const usuario = await pedirUserinfo(oidc, tokens.access_token, idClaims.sub);

    await regenerar(req); // sesión nueva al iniciar sesión, para evitar la fijación de sesión
    req.session.usuario = usuario;
    req.session.idClaims = idClaims;
    req.session.recorrido = [
      ['GET', servidor.authorization_endpoint, `scope=${SCOPES}, state, nonce y code_challenge (S256)`],
      ['GET', redirectUri, 'VU ONE devolvió code y state. El state coincidió.'],
      ['POST', servidor.token_endpoint, 'Se cambió el code, junto con el code_verifier, por los tokens.'],
      ['GET', servidor.userinfo_endpoint, 'Se pidieron los datos de la persona con el access_token.'],
    ];
    guardarTokens(req, tokens);
    await guardar(req);
    res.redirect('/panel');
  });

  app.get('/panel', exigirSesion, (req, res) => {
    const { usuario, idClaims, tokens, recorrido, aviso } = req.session;
    delete req.session.aviso;
    res.send(
      paginaPanel({
        usuario,
        idClaims,
        accessClaims: leerClaims(tokens.access),
        vence: tokens.vence,
        puedeRenovar: Boolean(tokens.refresh),
        recorrido,
        aviso,
      }),
    );
  });

  app.post('/renovar', exigirSesion, async (req, res) => {
    const { tokens } = req.session;
    if (!tokens.refresh) {
      req.session.aviso = { titulo: 'El cliente no recibió un refresh_token', datos: 'Agregá "Token de Actualización" a los tipos de concesión.' };
    } else {
      guardarTokens(req, await renovar(oidc, tokens.refresh));
      req.session.aviso = { titulo: 'Token renovado', datos: 'Cambió el access_token y no hizo falta otro login.' };
    }
    await guardar(req);
    res.redirect('/panel');
  });

  app.post('/llamar-api', exigirSesion, async (req, res) => {
    const respuesta = await fetch(`${config.baseUrl}/api/perfil`, {
      headers: { Authorization: `Bearer ${req.session.tokens.access}` },
    });
    req.session.aviso = {
      titulo: `GET /api/perfil respondió ${respuesta.status}`,
      datos: JSON.stringify(await respuesta.json(), null, 2),
    };
    await guardar(req);
    res.redirect('/panel');
  });

  app.post('/logout', exigirSesion, async (req, res) => {
    const url = urlDeLogout(oidc, req.session.tokens.id, `${config.baseUrl}/`);
    await new Promise((ok, mal) => req.session.destroy((e) => (e ? mal(e) : ok())));
    res.clearCookie('practica.sid').redirect(url.href);
  });

  // Express 5 trae acá también los errores de las funciones async.
  app.use((error, req, res, _next) => {
    // En la consola va solo el resumen: nunca registres tokens ni el secreto.
    const codigo = error.error ?? error.code ?? error.name;
    console.error(`[error] ${req.method} ${req.path}: ${codigo} ${error.error_description ?? error.cause?.message ?? error.message}`);
    if (req.path.startsWith('/api/')) return res.status(503).json({ error: 'servicio_no_disponible' });
    res.status(400).send(paginaError('No se pudo completar la operación', codigo));
  });

  return app;
}

function exigirSesion(req, res, next) {
  if (!req.session.usuario) return res.redirect('/');
  next();
}

function guardarTokens(req, tokens) {
  const anteriores = req.session.tokens ?? {};
  req.session.tokens = {
    access: tokens.access_token,
    id: tokens.id_token ?? anteriores.id,
    refresh: tokens.refresh_token ?? anteriores.refresh, // si llega uno nuevo, reemplaza al viejo
    vence: Date.now() + (tokens.expiresIn() ?? 0) * 1000,
  };
}

// Solo para mostrar en pantalla: decodificar no es verificar. La verificación está en api.js.
function leerClaims(jwt) {
  try {
    return decodeJwt(jwt);
  } catch {
    return { aviso: 'El access_token no es un JWT. Elegí "Autocontenido (JWT)" en la consola.' };
  }
}

const guardar = (req) => new Promise((ok, mal) => req.session.save((e) => (e ? mal(e) : ok())));
const regenerar = (req) => new Promise((ok, mal) => req.session.regenerate((e) => (e ? mal(e) : ok())));
