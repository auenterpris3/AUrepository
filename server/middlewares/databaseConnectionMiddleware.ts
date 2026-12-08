// server/middlewares/databaseConnectionMiddleware.ts

import { Pool, RowDataPacket } from 'mysql2/promise';
import { databasePool } from '../config/database.js';
import { IHttpResponse } from '../types/http.js';
import { IDatabaseHealthStatus, IMiddlewareRequest, MiddlewareFn } from './types.js';

interface ITableCountRow extends RowDataPacket {
  total_tablas: number;
}

export interface IDatabaseMiddlewareOptions {
  /** Pool MySQL a utilizar (por defecto el pool central de server/config/database.ts). */
  pool?: Pool | undefined;
  /** Intervalo en ms para reutilizar un ping exitoso y evitar sobrecargar MySQL en cada petición. */
  cacheTtlMs?: number | undefined;
  /** Si es true, consulta también el conteo de tablas del esquema au_corporation_db. */
  verificarEsquema?: boolean | undefined;
}

/**
 * Verifica directamente el puente entre el proyecto Node.js/TypeScript y MySQL.
 * Útil tanto para pruebas de arranque como para diagnósticos de salud en tiempo real.
 */
export async function verificarPuenteBaseDatos(
  pool: Pool = databasePool,
  verificarEsquema = false
): Promise<IDatabaseHealthStatus> {
  const inicio = Date.now();
  const baseDatos = process.env.DB_NAME ?? 'au_corporation_db';

  try {
    const connection = await pool.getConnection();
    try {
      await connection.ping();

      let tablasDetectadas: number | undefined;
      if (verificarEsquema) {
        const [rows] = await connection.execute<ITableCountRow[]>(
          `SELECT COUNT(*) AS total_tablas
           FROM information_schema.tables
           WHERE table_schema = ? AND table_type = 'BASE TABLE'`,
          [baseDatos]
        );
        tablasDetectadas = Number(rows[0]?.total_tablas ?? 0);
      }

      return {
        conectado: true,
        baseDatos,
        latenciaMs: Date.now() - inicio,
        verificadoEn: new Date().toISOString(),
        tablasDetectadas
      };
    } finally {
      connection.release();
    }
  } catch (error) {
    return {
      conectado: false,
      baseDatos,
      latenciaMs: Date.now() - inicio,
      verificadoEn: new Date().toISOString(),
      error: (error as Error).message
    };
  }
}

/**
 * Middleware descentralizado de verificación de conexión a Base de Datos.
 * Garantiza que el puente hacia `au_corporation_db` esté operativo antes de llegar
 * a los controladores MVC; en caso contrario responde HTTP 503 de forma controlada.
 */
export function createDatabaseConnectionMiddleware(
  options: IDatabaseMiddlewareOptions = {}
): MiddlewareFn {
  const pool = options.pool ?? databasePool;
  const cacheTtlMs = options.cacheTtlMs ?? 15_000;
  const verificarEsquema = options.verificarEsquema ?? false;

  let lastCheckAt = 0;
  let lastStatus: IDatabaseHealthStatus | null = null;

  return async (req: IMiddlewareRequest, res: IHttpResponse, next) => {
    const ahora = Date.now();

    if (!lastStatus || !lastStatus.conectado || ahora - lastCheckAt > cacheTtlMs) {
      lastStatus = await verificarPuenteBaseDatos(pool, verificarEsquema);
      lastCheckAt = ahora;
    }

    req.dbHealth = lastStatus;

    if (!lastStatus.conectado) {
      res.status(503).json({
        ok: false,
        mensaje:
          'Puente con la base de datos au_corporation_db no disponible. Verifique el servicio MySQL y las credenciales.',
        datos: lastStatus,
        errores: lastStatus.error ? [lastStatus.error] : ['Conexión rechazada o agotada']
      });
      return;
    }

    await next();
  };
}

/**
 * Handler listo para exponer un endpoint de diagnóstico (ej. GET /api/health/db)
 * que valida en vivo el puente Proyecto <-> Base de Datos y el conteo de tablas 3FN.
 */
export async function databaseHealthCheckHandler(
  _req: IMiddlewareRequest,
  res: IHttpResponse,
  pool: Pool = databasePool
): Promise<void> {
  const status = await verificarPuenteBaseDatos(pool, true);

  if (!status.conectado) {
    res.status(503).json({
      ok: false,
      mensaje: 'Fallo en el puente entre el servidor AU y la base de datos MySQL.',
      datos: status,
      errores: status.error ? [status.error] : ['Sin respuesta del motor MySQL']
    });
    return;
  }

  const esquemaCompleto = (status.tablasDetectadas ?? 0) >= 25;
  res.status(200).json({
    ok: true,
    mensaje: esquemaCompleto
      ? 'Puente con la base de datos au_corporation_db operativo y esquema 3FN verificado.'
      : 'Conexión MySQL activa, pero el esquema parece incompleto (se esperan 25 tablas base).',
    datos: {
      ...status,
      esquemaEsperadoTablas: 25,
      esquemaCompleto
    }
  });
}
