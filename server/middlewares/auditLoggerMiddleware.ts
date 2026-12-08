// server/middlewares/auditLoggerMiddleware.ts

import crypto from 'node:crypto';
import { UserModel } from '../models/UserModel.js';
import { IHttpResponse } from '../types/http.js';
import { IMiddlewareRequest, MiddlewareFn } from './types.js';

export interface IAuditLoggerOptions {
  /** Modelo opcional para persistir mutaciones críticas directamente en `auditoria_seguridad`. */
  userModel?: UserModel | undefined;
  /** Activa escritura en base de datos para métodos POST/PATCH/DELETE. */
  persistirMutacionesEnBd?: boolean | undefined;
}

/**
 * Middleware de trazabilidad HTTP y auditoría forense.
 * Asigna un `requestId` único por solicitud, mide el tiempo total de respuesta
 * y opcionalmente persiste mutaciones sensibles en la tabla `auditoria_seguridad`.
 */
export function createAuditLoggerMiddleware(options: IAuditLoggerOptions = {}): MiddlewareFn {
  const persistirMutaciones = options.persistirMutacionesEnBd ?? false;

  return async (req: IMiddlewareRequest, _res: IHttpResponse, next) => {
    const incomingId = req.headers?.['x-request-id'];
    const requestId =
      typeof incomingId === 'string' && incomingId.trim().length > 0
        ? incomingId.trim()
        : `REQ-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;

    req.requestId = requestId;
    req.startedAtMs = Date.now();

    if (req.rawRes) {
      req.rawRes.setHeader('X-Request-Id', requestId);
    }

    await next();

    const duracionMs = Date.now() - (req.startedAtMs ?? Date.now());
    const method = (req.method ?? 'GET').toUpperCase();
    const pathname = req.pathname ?? '/';
    const rol = req.user?.codigoRol ?? 'ANONIMO';
    const ip = req.ip ?? '127.0.0.1';

    console.info(
      `[AU-AUDIT] ${requestId} | ${method} ${pathname} | rol=${rol} | ip=${ip} | ${duracionMs}ms`
    );

    if (
      persistirMutaciones &&
      options.userModel &&
      (method === 'POST' || method === 'PATCH' || method === 'DELETE')
    ) {
      try {
        await options.userModel.registrarEventoAuditoria({
          codigoEvento: `LOG-HTTP-${Date.now().toString().slice(-6)}`,
          idUsuario: req.user?.idUsuario ?? null,
          rolEnEvento: rol,
          accionEjecutada: `${method} ${pathname}`,
          direccionIp: ip,
          detalles: `requestId=${requestId}; duracionMs=${duracionMs}`
        });
      } catch (auditError) {
        console.warn(
          `[AU-AUDIT] No se pudo persistir el evento ${requestId} en auditoria_seguridad:`,
          (auditError as Error).message
        );
      }
    }
  };
}
