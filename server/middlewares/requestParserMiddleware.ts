// server/middlewares/requestParserMiddleware.ts

import { IHttpResponse } from '../types/http.js';
import { IMiddlewareRequest, MiddlewareFn } from './types.js';

export interface IRequestParserOptions {
  /** Tamaño máximo permitido para payloads JSON en bytes (por defecto 1 MB). */
  maxBodyBytes?: number | undefined;
}

/**
 * Recorre recursivamente el objeto del body para recortar espacios sobrantes
 * en cadenas de texto y evitar inconsistencias de validación.
 */
function sanitizarPayload(valor: unknown): unknown {
  if (typeof valor === 'string') {
    return valor.trim();
  }
  if (Array.isArray(valor)) {
    return valor.map(item => sanitizarPayload(item));
  }
  if (valor !== null && typeof valor === 'object') {
    const limpio: Record<string, unknown> = {};
    for (const [clave, contenido] of Object.entries(valor as Record<string, unknown>)) {
      limpio[clave] = sanitizarPayload(contenido);
    }
    return limpio;
  }
  return valor;
}

/**
 * Middleware descentralizado de lectura, validación de tamaño y sanitización de JSON.
 * Reemplaza el parseo inline de server/index.ts y garantiza respuestas HTTP 400/413
 * ante JSON malformado o cargas excesivas.
 */
export function createRequestParserMiddleware(options: IRequestParserOptions = {}): MiddlewareFn {
  const maxBodyBytes = options.maxBodyBytes ?? 1_048_576; // 1 MB

  return async (req: IMiddlewareRequest, res: IHttpResponse, next) => {
    const method = (req.method ?? 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
      req.body = {};
      await next();
      return;
    }

    if (!req.rawReq) {
      req.body = (sanitizarPayload(req.body ?? {}) as Record<string, unknown>);
      await next();
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;

    for await (const chunk of req.rawReq) {
      const bufferChunk = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      totalBytes += bufferChunk.length;

      if (totalBytes > maxBodyBytes) {
        res.status(413).json({
          ok: false,
          mensaje: `El cuerpo de la petición excede el límite permitido de ${maxBodyBytes} bytes.`
        });
        return;
      }

      chunks.push(bufferChunk);
    }

    const rawBody = Buffer.concat(chunks).toString('utf8').trim();
    if (!rawBody) {
      req.body = {};
      await next();
      return;
    }

    try {
      const parsed: unknown = JSON.parse(rawBody);
      if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        res.status(400).json({
          ok: false,
          mensaje: 'El cuerpo de la solicitud debe ser un objeto JSON válido.'
        });
        return;
      }
      req.body = sanitizarPayload(parsed) as Record<string, unknown>;
    } catch {
      res.status(400).json({
        ok: false,
        mensaje: 'Formato JSON inválido en el cuerpo de la solicitud.'
      });
      return;
    }

    await next();
  };
}
