// server/models/MppsRequestModel.ts

import { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export type EstatusSolicitudMpps =
  | 'BORRADOR'
  | 'EMITIDA_MPPS'
  | 'EN_REVISION_MPPS'
  | 'APROBADA_PARCIAL'
  | 'APROBADA_TOTAL'
  | 'RECIBIDA'
  | 'RECHAZADA';

export interface IRenglonBiologicoMpps {
  idVacuna: number;
  stockActualSubregion: number;
  demandaProyectada: number;
  cantidadSolicitada: number;
}

export interface IEmitirSolicitudMppsPayload {
  codigoSolicitud: string;
  numeroOficio: string;
  idSubregion: number;
  idUsuarioEmisor: number;
  fechaEmision: string;
  periodoCoberturaInicio: string;
  periodoCoberturaFin: string;
  justificacionNecesidad: string;
  documentoEscritoUrl: string;
  renglones: IRenglonBiologicoMpps[];
}

export interface IDictaminarSolicitudMppsPayload {
  idSolicitudMpps: number;
  estatus: 'APROBADA_TOTAL' | 'APROBADA_PARCIAL' | 'RECHAZADA';
  observacionesMpps: string;
  aprobacionesPorVacuna?: Array<{ idVacuna: number; cantidadAprobada: number }> | undefined;
}

export class MppsRequestModel {
  private db: Pool;

  constructor(databasePool: Pool) {
    this.db = databasePool;
  }

  /**
   * Regla 1 (Mecanismo de Solicitud Centralizada):
   * Registra transaccionalmente el Oficio Escrito Formal de la Subregión hacia el MPPS
   * junto con el desglose técnico de volúmenes requeridos por biológico.
   */
  public async emitirSolicitudEscritaMpps(payload: IEmitirSolicitudMppsPayload): Promise<number> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [headerResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO solicitudes_reabastecimiento_mpps
         (codigo_solicitud, numero_oficio, id_subregion, id_usuario_emisor, fecha_emision,
          periodo_cobertura_inicio, periodo_cobertura_fin, justificacion_necesidad,
          documento_escrito_url, estatus)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'EMITIDA_MPPS')`,
        [
          payload.codigoSolicitud,
          payload.numeroOficio,
          payload.idSubregion,
          payload.idUsuarioEmisor,
          payload.fechaEmision,
          payload.periodoCoberturaInicio,
          payload.periodoCoberturaFin,
          payload.justificacionNecesidad,
          payload.documentoEscritoUrl
        ]
      );

      const idSolicitudMpps = headerResult.insertId;

      for (const renglon of payload.renglones) {
        await connection.execute(
          `INSERT INTO detalle_solicitud_mpps
           (id_solicitud_mpps, id_vacuna, stock_actual_subregion, demanda_proyectada, cantidad_solicitada)
           VALUES (?, ?, ?, ?, ?)`,
          [
            idSolicitudMpps,
            renglon.idVacuna,
            renglon.stockActualSubregion,
            renglon.demandaProyectada,
            renglon.cantidadSolicitada
          ]
        );
      }

      await connection.commit();
      return idSolicitudMpps;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  public async listarSolicitudesPorSubregion(idSubregion: number): Promise<RowDataPacket[]> {
    const query = `
      SELECT 
        s.id_solicitud_mpps,
        s.codigo_solicitud,
        s.numero_oficio,
        s.fecha_emision,
        s.periodo_cobertura_inicio,
        s.periodo_cobertura_fin,
        s.justificacion_necesidad,
        s.documento_escrito_url,
        s.estatus,
        s.observaciones_mpps,
        GROUP_CONCAT(
          CONCAT(v.codigo_vacuna, ' (', d.cantidad_solicitada, ' dosis)')
          SEPARATOR ', '
        ) AS resumen_biologicos,
        SUM(d.cantidad_solicitada) AS volumen_total_solicitado
      FROM solicitudes_reabastecimiento_mpps s
      LEFT JOIN detalle_solicitud_mpps d ON d.id_solicitud_mpps = s.id_solicitud_mpps
      LEFT JOIN vacunas v ON v.id_vacuna = d.id_vacuna
      WHERE s.id_subregion = ?
      GROUP BY s.id_solicitud_mpps
      ORDER BY s.fecha_emision DESC, s.id_solicitud_mpps DESC
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query, [idSubregion]);
    return rows;
  }

  public async listarBandejaNacionalMpps(estatusFiltro?: EstatusSolicitudMpps): Promise<RowDataPacket[]> {
    const params: Array<string> = [];
    let whereClause = '';
    if (estatusFiltro) {
      whereClause = 'WHERE s.estatus = ?';
      params.push(estatusFiltro);
    }

    const query = `
      SELECT 
        s.id_solicitud_mpps,
        s.codigo_solicitud,
        s.numero_oficio,
        sr.codigo_subregion,
        sr.nombre AS nombre_subregion,
        s.fecha_emision,
        s.justificacion_necesidad,
        s.documento_escrito_url,
        s.estatus,
        GROUP_CONCAT(
          CONCAT(v.codigo_vacuna, ': ', d.cantidad_solicitada, ' dosis')
          SEPARATOR ', '
        ) AS resumen_biologicos
      FROM solicitudes_reabastecimiento_mpps s
      INNER JOIN estados_subregiones sr ON sr.id_subregion = s.id_subregion
      LEFT JOIN detalle_solicitud_mpps d ON d.id_solicitud_mpps = s.id_solicitud_mpps
      LEFT JOIN vacunas v ON v.id_vacuna = d.id_vacuna
      ${whereClause}
      GROUP BY s.id_solicitud_mpps
      ORDER BY s.fecha_emision DESC
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query, params);
    return rows;
  }

  /**
   * Dictamen central exclusivo del Ente Maestro (MPPS) sobre un Oficio Escrito Subregional.
   */
  public async dictaminarSolicitudMpps(payload: IDictaminarSolicitudMppsPayload): Promise<boolean> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [updateHeader] = await connection.execute<ResultSetHeader>(
        `UPDATE solicitudes_reabastecimiento_mpps
         SET estatus = ?,
             fecha_respuesta_mpps = CURDATE(),
             observaciones_mpps = ?
         WHERE id_solicitud_mpps = ?`,
        [payload.estatus, payload.observacionesMpps, payload.idSolicitudMpps]
      );

      if (updateHeader.affectedRows === 0) {
        throw new Error('No se encontró la solicitud escrita MPPS indicada.');
      }

      if (payload.estatus === 'APROBADA_TOTAL') {
        await connection.execute(
          `UPDATE detalle_solicitud_mpps
           SET cantidad_aprobada_mpps = cantidad_solicitada
           WHERE id_solicitud_mpps = ?`,
          [payload.idSolicitudMpps]
        );
      } else if (payload.estatus === 'RECHAZADA') {
        await connection.execute(
          `UPDATE detalle_solicitud_mpps
           SET cantidad_aprobada_mpps = 0
           WHERE id_solicitud_mpps = ?`,
          [payload.idSolicitudMpps]
        );
      } else if (payload.estatus === 'APROBADA_PARCIAL' && payload.aprobacionesPorVacuna) {
        for (const item of payload.aprobacionesPorVacuna) {
          await connection.execute(
            `UPDATE detalle_solicitud_mpps
             SET cantidad_aprobada_mpps = ?
             WHERE id_solicitud_mpps = ? AND id_vacuna = ?`,
            [item.cantidadAprobada, payload.idSolicitudMpps, item.idVacuna]
          );
        }
      }

      await connection.commit();
      return true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
