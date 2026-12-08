// server/middlewares/types.ts

import http from 'node:http';
import { IHttpRequest, IHttpResponse } from '../types/http.js';

/**
 * Estado del puente entre el servidor HTTP de AU Corporation y MySQL.
 */
export interface IDatabaseHealthStatus {
  conectado: boolean;
  baseDatos: string;
  latenciaMs: number;
  verificadoEn: string;
  tablasDetectadas?: number | undefined;
  error?: string | undefined;
}

/**
 * Extensión del contrato IHttpRequest con metadatos inyectados por la capa de Middlewares.
 */
export interface IMiddlewareRequest<
  TBody = Record<string, unknown>,
  TParams = Record<string, string>,
  TQuery = Record<string, string | undefined>
> extends IHttpRequest<TBody, TParams, TQuery> {
  requestId?: string | undefined;
  method?: string | undefined;
  pathname?: string | undefined;
  startedAtMs?: number | undefined;
  dbHealth?: IDatabaseHealthStatus | undefined;
  rawReq?: http.IncomingMessage | undefined;
  rawRes?: http.ServerResponse | undefined;
}

export type NextFunction = () => Promise<void> | void;

export type MiddlewareFn<
  TBody = Record<string, unknown>,
  TParams = Record<string, string>,
  TQuery = Record<string, string | undefined>
> = (
  req: IMiddlewareRequest<TBody, TParams, TQuery>,
  res: IHttpResponse,
  next: NextFunction
) => Promise<void> | void;

/**
 * Ejecuta una cadena ordenada de middlewares (patrón Chain of Responsibility).
 * Se detiene automáticamente si algún middleware corta el flujo sin invocar `next()`.
 */
export async function executeMiddlewarePipeline(
  middlewares: ReadonlyArray<MiddlewareFn>,
  req: IMiddlewareRequest,
  res: IHttpResponse
): Promise<void> {
  let currentIndex = -1;

  const dispatch = async (index: number): Promise<void> => {
    if (index <= currentIndex) {
      throw new Error('Error de pipeline: next() fue invocado más de una vez en el mismo middleware.');
    }
    currentIndex = index;

    const middleware = middlewares[index];
    if (!middleware) {
      return;
    }

    await middleware(req, res, () => dispatch(index + 1));
  };

  await dispatch(0);
}
