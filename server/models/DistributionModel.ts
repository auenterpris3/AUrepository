// server/models/DistributionModel.ts

import { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export interface IEjecutarDespachoPayload {
  codigoDistribucion: string;
  idPeticion: number;
  idAnalisis: number;
  idSubregion: number;
  idLote: number;
  idCentroSalud: number;
  idUsuarioDespacha: number;
  cantidadDespachada: number;
  temperaturaTransporteC: number;
  observaciones?: string | undefined;
}

export class DistributionModel {
  private db: Pool;

  constructor(databasePool: Pool) {
    this.db = databasePool;
  }

  /**
   * Regla 3 (Logística de Distribución Asistida por Demanda):
   * Ejecuta transaccionalmente una orden de despacho desde el almacén subregional hacia un
   * Centro de Salud subordinado, validando factibilidad previa, vigencia del lote y stock libre.
   */
  public async ejecutarDespachoAprobado(payload: IEjecutarDespachoPayload): Promise<number> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      // 1. Bloqueo pesimista (FOR UPDATE) para evitar condiciones de carrera en inventario_subregion
      const [stockRows] = await connection.execute<RowDataPacket[]>(
        `SELECT inv.cantidad_disponible, l.estatus_lote, l.fecha_vencimiento
         FROM inventario_subregion inv
         INNER JOIN lotes_vacunas l ON l.id_lote = inv.id_lote
         WHERE inv.id_subregion = ? AND inv.id_lote = ?
         FOR UPDATE`,
        [payload.idSubregion, payload.idLote]
      );

      const loteInfo = stockRows[0];
      if (!loteInfo) {
        throw new Error('El lote seleccionado no existe en el inventario de esta Subregión.');
      }

      if (String(loteInfo.estatus_lote) !== 'ACTIVO') {
        throw new Error('No se puede despachar un lote vencido, agotado o en cuarentena.');
      }

      if (Number(loteInfo.cantidad_disponible) < payload.cantidadDespachada) {
        throw new Error(
          'Existencias insuficientes en el almacén subregional; emita un Oficio Escrito Formal al MPPS.'
        );
      }

      // 2. Emitir cabecera de distribución (validada también por trg_distribucion_validar_factibilidad)
      const [distribucionResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO distribuciones_subregion_centro
         (codigo_distribucion, id_peticion, id_analisis, id_subregion, id_centro_salud,
          id_usuario_despacha, estatus, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, 'EN_TRANSITO', ?)`,
        [
          payload.codigoDistribucion,
          payload.idPeticion,
          payload.idAnalisis,
          payload.idSubregion,
          payload.idCentroSalud,
          payload.idUsuarioDespacha,
          payload.observaciones ?? 'Despacho asistido por motor de demanda demográfica'
        ]
      );

      const idDistribucion = distribucionResult.insertId;

      // 3. Registrar lote y temperatura de traslado (validado por trg_detalle_distribucion_validar_stock)
      await connection.execute(
        `INSERT INTO detalle_distribucion_centro
         (id_distribucion, id_lote, cantidad_despachada, temperatura_transporte_c)
         VALUES (?, ?, ?, ?)`,
        [idDistribucion, payload.idLote, payload.cantidadDespachada, payload.temperaturaTransporteC]
      );

      // 4. Descontar stock subregional disponible
      await connection.execute(
        `UPDATE inventario_subregion
         SET cantidad_disponible = cantidad_disponible - ?
         WHERE id_subregion = ? AND id_lote = ?`,
        [payload.cantidadDespachada, payload.idSubregion, payload.idLote]
      );

      // 5. Registrar egreso auditable en el Kardex (movimientos_inventario)
      await connection.execute(
        `INSERT INTO movimientos_inventario
         (tipo_movimiento, id_lote, id_subregion, id_centro_salud, id_distribucion,
          cantidad, id_usuario_responsable, observaciones)
         VALUES ('DESPACHO_A_CENTRO', ?, ?, ?, ?, ?, ?, ?)`,
        [
          payload.idLote,
          payload.idSubregion,
          payload.idCentroSalud,
          idDistribucion,
          -payload.cantidadDespachada,
          payload.idUsuarioDespacha,
          `Orden ${payload.codigoDistribucion} en tránsito (${payload.temperaturaTransporteC} °C)`
        ]
      );

      await connection.commit();
      return idDistribucion;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  public async listarDistribucionesPorSubregion(idSubregion: number): Promise<RowDataPacket[]> {
    const query = `
      SELECT
        d.id_distribucion,
        d.codigo_distribucion,
        cs.nombre AS centro_salud,
        l.codigo_lote,
        v.nombre AS vacuna,
        dd.cantidad_despachada,
        dd.temperatura_transporte_c,
        d.fecha_despacho,
        d.estatus
      FROM distribuciones_subregion_centro d
      INNER JOIN centros_salud cs ON cs.id_centro_salud = d.id_centro_salud
      INNER JOIN detalle_distribucion_centro dd ON dd.id_distribucion = d.id_distribucion
      INNER JOIN lotes_vacunas l ON l.id_lote = dd.id_lote
      INNER JOIN vacunas v ON v.id_vacuna = l.id_vacuna
      WHERE d.id_subregion = ?
      ORDER BY d.fecha_despacho DESC
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query, [idSubregion]);
    return rows;
  }
}
