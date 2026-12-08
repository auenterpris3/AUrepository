// server/middlewares/corsAndSecurityHeadersMiddleware.ts

import { IHttpResponse } from '../types/http.js';
import { IMiddlewareRequest, MiddlewareFn } from './types.js';

export interface ICorsSecurityOptions {
  /** Lista de orígenes permitidos (por defecto '*' en desarrollo local). */
  allowedOrigins?: string[] | undefined;
  /** Métodos HTTP habilitados en la API REST de AU Corporation. */
  allowedMethods?: string[] | undefined;
  /** Cabeceras aceptadas desde el cliente. */
  allowedHeaders?: string[] | undefined;
}

/**
 * Middleware descentralizado de CORS y cabeceras de endurecimiento HTTP.
 * Desacopla el manejo de preflight OPTIONS y añade cabeceras de seguridad
 * recomendadas para sistemas con datos clínicos y epidemiológicos.
 */
export function createCorsAndSecurityHeadersMiddleware(
  options: ICorsSecurityOptions = {}
): MiddlewareFn {
  const allowedOrigins = options.allowedOrigins ?? ['*'];
  const allowedMethods = (options.allowedMethods ?? ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS']).join(',');
  const allowedHeaders = (
    options.allowedHeaders ?? ['Content-Type', 'Authorization', 'X-Request-Id']
  ).join(', ');

  return async (req: IMiddlewareRequest, _res: IHttpResponse, next) => {
    const rawRes = req.rawRes;
    const originHeader = typeof req.headers?.origin === 'string' ? req.headers.origin : '*';
    const allowOrigin =
      allowedOrigins.includes('*') || allowedOrigins.includes(originHeader)
        ? allowedOrigins.includes('*')
          ? '*'
          : originHeader
        : allowedOrigins[0] ?? '';

    if (rawRes) {
      if (allowOrigin) {
        rawRes.setHeader('Access-Control-Allow-Origin', allowOrigin);
      }
      rawRes.setHeader('Access-Control-Allow-Methods', allowedMethods);
      rawRes.setHeader('Access-Control-Allow-Headers', allowedHeaders);
      rawRes.setHeader('X-Content-Type-Options', 'nosniff');
      rawRes.setHeader('X-Frame-Options', 'DENY');
      rawRes.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      rawRes.setHeader('Cache-Control', 'no-store');

      if (req.method === 'OPTIONS') {
        rawRes.writeHead(204);
        rawRes.end();
        return;
      }
    }

    await next();
  };
}
