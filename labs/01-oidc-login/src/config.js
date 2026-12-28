// Lee la configuración del entorno y falla temprano, con un mensaje claro, si falta algo.
export function leerConfig(env = process.env) {
  const faltan = ['VU_TENANT_HOST', 'VU_CLIENT_ID', 'VU_CLIENT_SECRET'].filter((v) => !env[v]?.trim());
  if (faltan.length) {
    throw new Error(`Faltan variables en el archivo .env: ${faltan.join(', ')}. Mirá .env.example.`);
  }

  const host = env.VU_TENANT_HOST.trim();
  if (!/^[a-z0-9.-]+$/i.test(host)) {
    throw new Error('VU_TENANT_HOST va sin https:// y sin barras, por ejemplo: mi-tenant.prod.vu-one.com');
  }

  const puerto = Number(env.PORT || 3000);
  return {
    // El "issuer" es la identidad del servidor de autorización. En VU ONE termina en /middleware.
    issuer: `https://${host}/middleware`,
    clientId: env.VU_CLIENT_ID.trim(),
    clientSecret: env.VU_CLIENT_SECRET.trim(),
    puerto,
    baseUrl: `http://127.0.0.1:${puerto}`,
  };
}
