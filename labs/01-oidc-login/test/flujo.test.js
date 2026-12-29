import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { after, before, test } from 'node:test';
import { crearApp } from '../src/app.js';
import { leerConfig } from '../src/config.js';
import { CLIENTE_SERVIDOR, CLIENTE_WEB, crearSimulador, PERSONA } from '../simulador/servidor.js';

const servidores = [];
let base;
let issuer;

async function reservar() {
  const servidor = createServer();
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  servidores.push(servidor);
  return servidor;
}

before(async () => {
  const [web, sim] = [await reservar(), await reservar()];
  base = `http://127.0.0.1:${web.address().port}`;
  const simulador = await crearSimulador({ puerto: sim.address().port, appUrl: base });
  issuer = simulador.issuer;
  sim.on('request', simulador.app);
  web.on(
    'request',
    await crearApp({ issuer, clientId: CLIENTE_WEB.id, clientSecret: CLIENTE_WEB.secreto, baseUrl: base }),
  );
});
after(() => servidores.forEach((s) => (s.closeAllConnections(), s.close())));

// Un navegador mínimo: guarda cookies por origen y sigue redirecciones.
class Navegador {
  cookies = new Map();
  async pedir(url, { form, seguir = true } = {}) {
    const { origin } = new URL(url);
    const propias = this.cookies.get(origin) ?? new Map();
    this.cookies.set(origin, propias);
    const res = await fetch(url, {
      method: form ? 'POST' : 'GET',
      body: form && new URLSearchParams(form),
      headers: { cookie: [...propias].map(([k, v]) => `${k}=${v}`).join('; ') },
      redirect: 'manual',
    });
    for (const linea of res.headers.getSetCookie()) {
      const [, nombre, valor] = /^([^=]+)=([^;]*)/.exec(linea);
      if (valor) propias.set(nombre, valor);
      else propias.delete(nombre);
    }
    const destino = res.headers.get('location');
    if (destino && seguir) return this.pedir(new URL(destino, url).href);
    return { status: res.status, url, destino, texto: await res.text() };
  }
  async ingresar() {
    const pantalla = await this.pedir(`${base}/login`);
    return this.pedir(pantalla.url, { form: PERSONA });
  }
}

async function tokenDeServicio() {
  const res = await fetch(`${issuer}/oauth2/token`, {
    method: 'POST',
    headers: { authorization: `Basic ${btoa(`${CLIENTE_SERVIDOR.id}:${CLIENTE_SERVIDOR.secreto}`)}` },
    body: new URLSearchParams({ grant_type: 'client_credentials', scope: 'role_admin' }),
  });
  assert.equal(res.status, 200);
  return (await res.json()).access_token;
}

test('login completo: entra, llama a la API, renueva y cierra la sesión', async () => {
  const nav = new Navegador();
  const panel = await nav.ingresar();
  assert.equal(panel.url, `${base}/panel`);
  assert.match(panel.texto, /Hola, Ana/);
  assert.match(panel.texto, /Hay refresh_token/);
  assert.doesNotMatch(panel.texto, /eyJ/, 'los tokens crudos no llegan al navegador');

  const api = await nav.pedir(`${base}/llamar-api`, { form: {} });
  assert.match(api.texto, /respondió 200/);
  assert.match(api.texto, /identity_id/);

  assert.match((await nav.pedir(`${base}/renovar`, { form: {} })).texto, /Token renovado/);
  assert.match((await nav.pedir(`${base}/llamar-api`, { form: {} })).texto, /respondió 200/);

  const logout = await nav.pedir(`${base}/logout`, { form: {} });
  const xsrf = /name="xsrf" value="([^"]+)"/.exec(logout.texto)[1];
  const accion = /action="([^"]+)"/.exec(logout.texto)[1];
  const fin = await nav.pedir(accion, { form: { xsrf, logout: 'yes' } });
  assert.equal(new URL(fin.url).origin, base);
  assert.match(fin.texto, /Iniciar sesión/);
  assert.match((await nav.pedir(`${base}/login`)).texto, /Simulador local/, 'pide la contraseña otra vez');
});

test('una contraseña incorrecta no entra', async () => {
  const nav = new Navegador();
  const pantalla = await nav.pedir(`${base}/login`);
  const res = await nav.pedir(pantalla.url, { form: { ...PERSONA, clave: 'otra' } });
  assert.equal(res.status, 401);
});

test('un callback con otro state se rechaza y no deja repetir el intento', async () => {
  const nav = new Navegador();
  await nav.pedir(`${base}/login`, { seguir: false });
  const falso = `${base}/callback?code=robado&state=otro&iss=${encodeURIComponent(issuer)}`;
  const res = await nav.pedir(falso);
  assert.equal(res.status, 400);
  assert.match((await nav.pedir(falso)).texto, /No hay un login en curso/);
  assert.equal((await nav.pedir(`${base}/panel`)).url, `${base}/`);
});

test('la API responde 401 sin token o con un token alterado', async () => {
  assert.equal((await fetch(`${base}/api/perfil`)).status, 401);
  const [cabecera, , firma] = (await tokenDeServicio()).split('.');
  const datos = Buffer.from(
    JSON.stringify({ iss: issuer, exp: 9999999999, tenant_id: 'x', active_scope: 'TENANT', identity_id: 'intruso' }),
  ).toString('base64url');
  const res = await fetch(`${base}/api/perfil`, { headers: { authorization: `Bearer ${cabecera}.${datos}.${firma}` } });
  assert.equal(res.status, 401);
  assert.deepEqual(await res.json(), { error: 'token_invalido' });
});

test('la API responde 403 a un token de servicio, que sí puede listar identidades', async () => {
  const headers = { authorization: `Bearer ${await tokenDeServicio()}` };
  assert.equal((await fetch(`${base}/api/perfil`, { headers })).status, 403);
  const lista = await fetch(`${issuer}/api/v1/identities`, { headers });
  assert.equal((await lista.json()).content[0].identityType, 'PERSON');
});

test('la configuración avisa qué falta y arma el issuer del tenant', () => {
  assert.throws(() => leerConfig({}), /VU_TENANT_HOST, VU_CLIENT_ID, VU_CLIENT_SECRET/);
  const env = { VU_TENANT_HOST: 'x-y-1.prod.vu-one.com', VU_CLIENT_ID: 'a', VU_CLIENT_SECRET: 'b' };
  assert.equal(leerConfig(env).issuer, 'https://x-y-1.prod.vu-one.com/middleware');
  assert.throws(() => leerConfig({ ...env, VU_TENANT_HOST: 'https://x' }), /sin https/);
});
