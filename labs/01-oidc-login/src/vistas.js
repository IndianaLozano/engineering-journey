// HTML simple, sin framework: lo importante de esta práctica es el login.
export const escapar = (v) =>
  String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const SIGNIFICADO = {
  iss: 'Quién emitió el token',
  sub: 'Identificador de quien inició sesión',
  aud: 'Para quién es el token',
  exp: 'Cuándo vence',
  iat: 'Cuándo se emitió',
  nonce: 'Ata el id_token a este login',
  sid: 'Identificador de la sesión',
  tenant_id: 'La instancia de VU ONE',
  active_scope: 'Alcance: todo el tenant o un negocio',
  business_id: 'El negocio dentro del tenant',
  channel_id: 'El canal, si el cliente está fijado a uno',
  identity_id: 'La persona',
  account_id: 'La cuenta con la que esa persona entró',
  account_type: 'CUSTOMER, WORKFORCE o SERVICE',
  account_state: 'Estado de la cuenta',
  login_slug: 'Slug de la pantalla de ingreso del negocio',
  scope: 'Permisos concedidos',
};

function pagina(titulo, cuerpo) {
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapar(titulo)}</title>
<style>
:root{color-scheme:light dark;--f:light-dark(#f7f7f5,#17191c);--c:light-dark(#fff,#202327);--t:light-dark(#1d2126,#eceef0);--s:light-dark(#596068,#a5adb5);--l:light-dark(#dcdedc,#363b41);--a:light-dark(#14594f,#7fd1c2);--ta:light-dark(#fff,#10201d)}
*{box-sizing:border-box}body{margin:0;background:var(--f);color:var(--t);font:16px/1.55 system-ui,sans-serif}
main{max-width:860px;margin:auto;padding:40px 20px}h1{font-size:1.7rem;line-height:1.2;margin:0 0 8px}h2{font-size:1.1rem;margin:32px 0 8px}p{margin:0 0 16px}
.s{color:var(--s)}.acciones{display:flex;flex-wrap:wrap;gap:10px;margin:20px 0}
button,.boton{display:inline-block;font:inherit;font-weight:600;padding:10px 16px;border-radius:6px;border:1px solid var(--a);background:none;color:var(--a);cursor:pointer;text-decoration:none}
.p{background:var(--a);color:var(--ta)}:focus-visible{outline:3px solid var(--a);outline-offset:2px}
.tabla{overflow-x:auto;background:var(--c);border:1px solid var(--l);border-radius:6px}table{border-collapse:collapse;width:100%;font-size:.9rem}
td,th{text-align:left;vertical-align:top;padding:8px 12px;border-bottom:1px solid var(--l)}tr:last-child td{border-bottom:0}
code,pre{font-family:ui-monospace,monospace;font-size:.86rem;overflow-wrap:anywhere}pre{white-space:pre-wrap;margin:6px 0 0}
.aviso{background:var(--c);border:1px solid var(--a);border-radius:6px;padding:14px 16px;margin:20px 0}ol{padding-left:22px}li{margin-bottom:8px}
label{display:block;margin:0 0 14px}input{display:block;font:inherit;width:100%;max-width:340px;padding:9px;margin-top:4px;border:1px solid var(--s);border-radius:6px;background:var(--c);color:var(--t)}
</style></head><body><main>${cuerpo}</main></body></html>`;
}

const mostrar = (clave, valor) => {
  if (['exp', 'iat', 'auth_time', 'nbf'].includes(clave)) return new Date(valor * 1000).toLocaleString('es-AR', { hourCycle: 'h23' });
  return typeof valor === 'object' ? JSON.stringify(valor) : valor;
};

const tabla = (claims) => `<div class="tabla"><table><thead><tr><th>Dato</th><th>Valor</th><th>Qué es</th></tr></thead><tbody>${Object.entries(claims)
  .map(([k, v]) => `<tr><td><code>${escapar(k)}</code></td><td><code>${escapar(mostrar(k, v))}</code></td><td class="s">${escapar(SIGNIFICADO[k] ?? '')}</td></tr>`)
  .join('')}</tbody></table></div>`;

export const paginaInicio = ({ issuer }) =>
  pagina(
    'Práctica de login con VU ONE',
    `<h1>Práctica de login con VU ONE</h1>
<p>Esta app no guarda contraseñas. Delega el ingreso y recibe tokens que prueban quién sos.</p>
<div class="acciones"><a class="boton p" href="/login">Iniciar sesión</a></div>
<p class="s">Servidor de identidad: <code>${escapar(issuer)}</code></p>`,
  );

export const paginaPanel = ({ usuario, idClaims, accessClaims, vence, puedeRenovar, recorrido, aviso }) =>
  pagina(
    'Tu sesión',
    `<h1>Hola, ${escapar(usuario.given_name ?? usuario.preferred_username ?? usuario.email ?? usuario.sub)}</h1>
<p class="s">El access_token vence a las ${escapar(new Date(vence).toLocaleTimeString('es-AR', { hourCycle: 'h23' }))}. ${puedeRenovar ? 'Hay refresh_token.' : 'No hay refresh_token.'}</p>
<div class="acciones">
<form method="post" action="/llamar-api"><button class="p">Llamar a la API</button></form>
<form method="post" action="/renovar"><button>Renovar token</button></form>
<form method="post" action="/logout"><button>Cerrar sesión</button></form></div>
${aviso ? `<div class="aviso" role="status"><strong>${escapar(aviso.titulo)}</strong><pre>${escapar(aviso.datos)}</pre></div>` : ''}
<h2>Qué pasó durante el login</h2>
<ol>${recorrido.map(([m, u, d]) => `<li><code>${escapar(m)} ${escapar(u)}</code><br><span class="s">${escapar(d)}</span></li>`).join('')}</ol>
<h2>userinfo: los datos de la persona</h2>${tabla(usuario)}
<h2>id_token: la prueba del login, para esta app</h2>${tabla(idClaims)}
<h2>access_token: la llave para llamar a una API</h2>${tabla(accessClaims)}`,
  );

export const paginaError = (titulo, detalle) =>
  pagina(titulo, `<h1>${escapar(titulo)}</h1><p><code>${escapar(detalle)}</code></p><div class="acciones"><a class="boton" href="/">Volver al inicio</a></div>`);

// Pantalla de ingreso del simulador. Es deliberadamente distinta de la de VU ONE.
export const paginaIngresoSimulado = ({ accion, error, usuario, clave }) =>
  pagina(
    'Simulador local',
    `<h1>Simulador local</h1>
<p>Esta pantalla no es de VU. Ocupa el lugar de la pantalla de ingreso de tu tenant mientras practicás sin cuenta.</p>
${error ? `<div class="aviso" role="alert">${escapar(error)}</div>` : ''}
<form method="post" action="${escapar(accion)}">
<label>E-mail<input name="email" type="email" required autofocus></label>
<label>Contraseña<input name="clave" type="password" required></label>
<button class="p">Ingresar</button></form>
<p class="s" style="margin-top:20px">Datos de prueba: <code>${escapar(usuario)}</code> y <code>${escapar(clave)}</code></p>`,
  );
