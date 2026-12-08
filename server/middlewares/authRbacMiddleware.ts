// server/middlewares/authRbacMiddleware.ts

import crypto from 'node:crypto';
import { CodigoRolAU, IAuthenticatedUser, IHttpResponse } from '../types/http.js';
import { IMiddlewareRequest, MiddlewareFn } from './types.js';

export interface ISessionTokenPayload extends IAuthenticatedUser {
  exp: number; // Timestamp Unix en segundos
}

const DEFAULT_TOKEN_SECRET = 'au-corporation-dev-secret-change-in-production';

function getTokenSecret(): string {
  return process.env.AU_AUTH_SECRET ?? DEFAULT_TOKEN_SECRET;
}

/**
 * Emite un token de sesión compacto firmado con HMAC-SHA256 (sin dependencias externas)
 * para autenticar peticiones hacia la API REST de AU Corporation.
 */
export function firmarTokenSesion(
  user: IAuthenticatedUser,
  ttlSeconds = 28_800 // 8 horas de jornada laboral
): string {
  const payload: ISessionTokenPayload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds
  };
  const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto
    .createHmac('sha256', getTokenSecret())
    .update(encodedPayload)
    .digest('base64url');

  return `${encodedPayload}.${signature}`;
}

/**
 * Verifica la firma criptográfica y vigencia de un token Bearer emitido por AU Corporation.
 */
export function verificarTokenSesion(token: string): IAuthenticatedUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const encodedPayload = parts[0];
  const providedSig = parts[1];
  if (!encodedPayload || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getTokenSecret())
    .update(encodedPayload)
    .digest('base64url');

  const sigBufferA = Buffer.from(providedSig, 'utf8');
  const sigBufferB = Buffer.from(expectedSig, 'utf8');
  if (sigBufferA.length !== sigBufferB.length) return null;
  if (!crypto.timingSafeEqual(sigBufferA, sigBufferB)) return null;

  try {
    const decoded = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8')
    ) as ISessionTokenPayload;

    if (!decoded.exp || decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      idUsuario: decoded.idUsuario,
      username: decoded.username,
      codigoRol: decoded.codigoRol,
      idPersonal: decoded.idPersonal,
      idSubregion: decoded.idSubregion,
      idCentroSalud: decoded.idCentroSalud
    };
  } catch {
    return null;
  }
}

/**
 * Middleware de autenticación: extrae `Authorization: Bearer <token>`,
 * valida la firma e hidrata `req.user` (IAuthenticatedUser).
 */
export function createAuthMiddleware(options: { obligatorio?: boolean } = {}): MiddlewareFn {
  const obligatorio = options.obligatorio ?? true;

  return async (req: IMiddlewareRequest, res: IHttpResponse, next) => {
    const rawHeader = req.headers?.authorization;
    const authHeader = Array.isArray(rawHeader) ? rawHeader[0] : rawHeader;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      if (obligatorio) {
        res.status(401).json({
          ok: false,
          mensaje: 'Acceso no autorizado: se requiere un token institucional Bearer válido.'
        });
        return;
      }
      await next();
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    const usuario = verificarTokenSesion(token);

    if (!usuario) {
      res.status(401).json({
        ok: false,
        mensaje: 'Sesión inválida o expirada. Inicie sesión nuevamente en AU Corporation.'
      });
      return;
    }

    req.user = usuario;
    await next();
  };
}

/**
 * Middleware RBAC: restringe el acceso de una ruta a los roles institucionales permitidos
 * (MASTER, SUBREGION, COORDINADOR_CS, OPERADOR_VAC, REGISTRADOR, MEDICO_EXAMINADOR).
 */
export function requireRoles(...rolesPermitidos: CodigoRolAU[]): MiddlewareFn {
  return async (req: IMiddlewareRequest, res: IHttpResponse, next) => {
    if (!req.user) {
      res.status(401).json({
        ok: false,
        mensaje: 'Identidad de usuario no verificada para evaluar privilegios RBAC.'
      });
      return;
    }

    if (!rolesPermitidos.includes(req.user.codigoRol)) {
      res.status(403).json({
        ok: false,
        mensaje: `Privilegios insuficientes. El rol '${req.user.codigoRol}' no tiene autorización para esta operación.`
      });
      return;
    }

    await next();
  };
}

/**
 * Middleware de aislamiento jurisdiccional: garantiza que un usuario SUBREGION
 * o de CENTRO_SALUD solo opere sobre su propia jurisdicción (salvo rol MASTER).
 */
export function requireJurisdictionScope(
  paramKey: 'idSubregion' | 'idCentroSalud'
): MiddlewareFn {
  return async (req: IMiddlewareRequest, res: IHttpResponse, next) => {
    if (!req.user) {
      res.status(401).json({
        ok: false,
        mensaje: 'Debe iniciar sesión para validar su ámbito jurisdiccional.'
      });
      return;
    }

    if (req.user.codigoRol === 'MASTER') {
      await next();
      return;
    }

    const requestedId = Number(req.params[paramKey] ?? req.body[paramKey]);
    const userJurisdictionId =
      paramKey === 'idSubregion' ? req.user.idSubregion : req.user.idCentroSalud;

    if (requestedId && userJurisdictionId && requestedId !== userJurisdictionId) {
      res.status(403).json({
        ok: false,
        mensaje: `Violación de ámbito territorial: su cuenta no pertenece a la jurisdicción solicitada (${paramKey}=${requestedId}).`
      });
      return;
    }

    await next();
  };
}
