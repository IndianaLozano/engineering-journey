import { Router } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';

// Una API protegida. No conoce la sesión web: solo confía en el access_token que recibe.
// En un sistema real sería otro servicio; acá vive en la misma app para simplificar.
export function crearApi({ issuer, jwksUri }) {
  // Guarda las claves públicas en memoria y las vuelve a pedir si aparece una desconocida.
  const claves = createRemoteJWKSet(new URL(jwksUri));

  async function exigirToken(req, res, next) {
    const token = /^Bearer (\S+)$/i.exec(req.get('authorization') ?? '')?.[1];
    if (!token) {
      return res.status(401).set('WWW-Authenticate', 'Bearer').json({ error: 'falta_token' });
    }
    try {
      const { payload } = await jwtVerify(token, claves, {
        issuer,
        algorithms: ['RS256'],
        requiredClaims: ['exp', 'tenant_id', 'active_scope'],
      });
      req.token = payload;
    } catch (error) {
      // Si falla la red o el servidor de claves, el token no es el culpable.
      if (!esErrorDelToken(error)) return next(error);
      return res
        .status(401)
        .set('WWW-Authenticate', 'Bearer error="invalid_token"')
        .json({ error: 'token_invalido' });
    }
    next();
  }

  // 401 es "no sé quién sos". 403 es "sé quién sos, pero no podés".
  function exigirPersona(req, res, next) {
    // Los tokens de client_credentials no traen identity_id: detrás no hay una persona.
    if (!req.token.identity_id) return res.status(403).json({ error: 'solo_para_personas' });
    next();
  }

  const api = Router();
  api.get('/perfil', exigirToken, exigirPersona, (req, res) => {
    const { tenant_id, active_scope, business_id, identity_id, account_id, exp } = req.token;
    res.json({
      mensaje: 'La API verificó la firma de tu token con la clave pública del servidor de identidad.',
      tenant_id,
      active_scope,
      business_id,
      identity_id,
      account_id,
      vence: new Date(exp * 1000).toISOString(),
    });
  });
  return api;
}

const ERRORES_DEL_TOKEN = new Set([
  'ERR_JWT_EXPIRED',
  'ERR_JWT_CLAIM_VALIDATION_FAILED',
  'ERR_JWT_INVALID',
  'ERR_JWS_INVALID',
  'ERR_JWS_SIGNATURE_VERIFICATION_FAILED',
  'ERR_JWKS_NO_MATCHING_KEY',
  'ERR_JOSE_ALG_NOT_ALLOWED',
  'ERR_JOSE_NOT_SUPPORTED',
]);
const esErrorDelToken = (error) => ERRORES_DEL_TOKEN.has(error.code);
