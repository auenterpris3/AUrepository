// server/middlewares/errorHandlerMiddleware.ts

import { IHttpResponse } from '../types/http.js';
import { IMiddlewareRequest, MiddlewareFn } from './types.js';

export interface IMySqlLikeError extends Error {
  code?: string | undefined;
  errno?: number | undefined;
  sqlState?: string | undefined;
}

export interface IErrorMappingResult {
  statusCode: number;
  mensaje: string;
  detalle?: string | undefined;
}

/**
 * Traduce errores de MySQL (incluidos los triggers de reglas de negocio SQLSTATE 45000)
 * y excepciones de aplicación a códigos HTTP semánticos sin exponer trazas internas.
 */
export function mapearErrorSistema(error: unknown): IErrorMappingResult {
  const err = error as IMySqlLikeError;
  const code = err?.code;
  const sqlState = err?.sqlState;
  const rawMessage = err?.message ?? 'Error interno inesperado.';

  // Errores de conectividad del puente con MySQL
  if (
    code === 'ECONNREFUSED' ||
    code === 'PROTOCOL_CONNECTION_LOST' ||
    code === 'ETIMEDOUT' ||
    code === 'ENOTFOUND' ||
    code === 'ER_ACCESS_DENIED_ERROR'
  ) {
    return {
      statusCode: 503,
      mensaje:
        'Servicio temporalmente no disponible: no se pudo establecer comunicación con la base de datos au_corporation_db.',
      detalle: code
    };
  }

  // Compuertas de reglas de negocio lanzadas por triggers SQL (schema.sql -> SIGNAL SQLSTATE '45000')
  if (sqlState === '45000') {
    return {
      statusCode: 422,
      mensaje: rawMessage
    };
  }

  // Registro duplicado (ej. cédula, código de lote, número de oficio)
  if (code === 'ER_DUP_ENTRY') {
    return {
      statusCode: 409,
      mensaje: 'Conflicto de integridad: ya existe un registro con el identificador único proporcionado.',
      detalle: code
    };
  }

  // Violación de clave foránea (ej. vacuna, parroquia o subregión inexistente)
  if (code === 'ER_NO_REFERENCED_ROW_2' || code === 'ER_ROW_IS_REFERENCED_2') {
    return {
      statusCode: 400,
      mensaje: 'Error de integridad referencial: alguna entidad relacionada no existe o está en uso.',
      detalle: code
    };
  }

  return {
    statusCode: 500,
    mensaje: 'Error interno inesperado en el servidor AU Corporation.',
    detalle: process.env.NODE_ENV === 'production' ? undefined : rawMessage
  };
}

/**
 * Middleware envolvente (wrapper) que captura cualquier excepción no controlada
 * en la cadena de middlewares o controladores y entrega una respuesta JSON uniforme.
 */
export function createErrorHandlerMiddleware(): MiddlewareFn {
  return async (req: IMiddlewareRequest, res: IHttpResponse, next) => {
    try {
      await next();
    } catch (error) {
      const mapeado = mapearErrorSistema(error);
      const requestId = req.requestId ?? 'SIN-ID';

      console.error(`[AU-ERROR] ${requestId} | HTTP ${mapeado.statusCode} |`, error);

      res.status(mapeado.statusCode).json(
        mapeado.detalle
          ? {
              ok: false,
              mensaje: mapeado.mensaje,
              errores: [mapeado.detalle]
            }
          : {
              ok: false,
              mensaje: mapeado.mensaje
            }
      );
    }
  };
}
