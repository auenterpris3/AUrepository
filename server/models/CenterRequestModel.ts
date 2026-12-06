// server/models/CenterRequestModel.ts

import { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export interface ICapturaPeticionCentroPayload {
  codigoPeticion: string;
  idCentroSalud: number;
  idSubregion: number;
  idUsuarioSolicitante: number;
  prioridad: 'NORMAL' | 'ALTA' | 'EMERGENCIA_EPIDEMIOLOGICA';
  justificacion: string;
  idVacuna: number;
  stockActualCentro: number;
  cantidadSolicitada: number;
}

export interface IAnalisisDemograficoPayload {
  idPeticion: number;
  idEstadistica: number;
  idUsuarioEvaluador: number | null;
  poblacionObjetivoEvaluada: number;
  dosisAplicadasTerritorio: number;
  stockSubregionEvaluado: number;
  porcentajeFactibilidad: number;
  dictamenTecnico: string;
}

export interface IConfirmarRecepcionCentroPayload {
  idDistribucion: number;
  idCentroSalud: number;
  idUsuarioRecibe: number;
  temperaturaArriboC: number;
}

export class CenterRequestModel {
  private db: Pool;

  constructor(databasePool: Pool) {
    this.db = databasePool;
  }

  /**
   * Emite una petición digital Micro (Centro de Salud -> Subregión competente).
   * Validado adicionalmente por el trigger trg_peticion_validar_jurisdiccion.
   */
  public async crearPeticionCentro(payload: ICapturaPeticionCentroPayload): Promise<number> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [headerResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO peticiones_biologicos_centro
         (codigo_peticion, id_centro_salud, id_subregion, id_usuario_solicitante,
          prioridad, justificacion, estatus)
         VALUES (?, ?, ?, ?, ?, ?, 'EN_EVALUACION')`,
        [
          payload.codigoPeticion,
          payload.idCentroSalud,
          payload.idSubregion,
          payload.idUsuarioSolicitante,
          payload.prioridad,
          payload.justificacion
        ]
      );

      const idPeticion = headerResult.insertId;

      await connection.execute(
        `INSERT INTO detalle_peticion_centro
         (id_peticion, id_vacuna, stock_actual_centro, cantidad_solicitada)
         VALUES (?, ?, ?, ?)`,
        [idPeticion, payload.idVacuna, payload.stockActualCentro, payload.cantidadSolicitada]
      );

      await connection.commit();
      return idPeticion;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Compuerta obligatoria ("si y solo si"):
   * Registra el análisis demográfico territorial de la parroquia del Centro de Salud
   * y actualiza el estatus de la petición según factibilidad y disponibilidad subregional.
   */
  public async registrarAnalisisDemografico(
    payload: IAnalisisDemograficoPayload
  ): Promise<{ idAnalisis: number; esFactible: boolean; requiereMacro: boolean }> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const brechaCobertura = Math.max(
        payload.poblacionObjetivoEvaluada - payload.dosisAplicadasTerritorio,
        0
      );
      const esFactible = payload.porcentajeFactibilidad >= 50.0 && brechaCobertura > 0;
      const requiereMacro = esFactible && payload.stockSubregionEvaluado < brechaCobertura;

      const [analisisResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO analisis_factibilidad_demografica
         (id_peticion, id_estadistica, id_usuario_evaluador, poblacion_objetivo_evaluada,
          dosis_aplicadas_territorio, brecha_cobertura_estimada, stock_subregion_evaluado,
          porcentaje_factibilidad, es_factible, requiere_reabastecimiento_macro, dictamen_tecnico)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          payload.idPeticion,
          payload.idEstadistica,
          payload.idUsuarioEvaluador,
          payload.poblacionObjetivoEvaluada,
          payload.dosisAplicadasTerritorio,
          brechaCobertura,
          payload.stockSubregionEvaluado,
          payload.porcentajeFactibilidad,
          esFactible,
          requiereMacro,
          payload.dictamenTecnico
        ]
      );

      const nuevoEstatus = !esFactible
        ? 'RECHAZADA_FACTIBILIDAD'
        : requiereMacro
          ? 'EN_ESPERA_MACRO'
          : 'APROBADA_DISTRIBUCION';

      await connection.execute(
        `UPDATE peticiones_biologicos_centro SET estatus = ? WHERE id_peticion = ?`,
        [nuevoEstatus, payload.idPeticion]
      );

      await connection.commit();
      return {
        idAnalisis: analisisResult.insertId,
        esFactible,
        requiereMacro
      };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  public async obtenerAnalisisTerritorialPorSubregion(
    idSubregion?: number
  ): Promise<RowDataPacket[]> {
    if (idSubregion) {
      const [rows] = await this.db.execute<RowDataPacket[]>(
        `SELECT * FROM vw_analisis_territorial_distribucion WHERE id_subregion = ?`,
        [idSubregion]
      );
      return rows;
    }
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT * FROM vw_analisis_territorial_distribucion`
    );
    return rows;
  }

  public async listarStockCentroSalud(idCentroSalud: number): Promise<RowDataPacket[]> {
    const query = `
      SELECT
        inv.id_inventario_centro,
        l.id_lote,
        l.codigo_lote,
        v.codigo_vacuna,
        v.nombre AS vacuna,
        l.fecha_vencimiento,
        inv.cantidad_recibida,
        inv.cantidad_disponible,
        inv.stock_minimo_alerta,
        inv.fecha_ultima_recepcion
      FROM inventario_centro_salud inv
      INNER JOIN lotes_vacunas l ON l.id_lote = inv.id_lote
      INNER JOIN vacunas v ON v.id_vacuna = l.id_vacuna
      WHERE inv.id_centro_salud = ?
      ORDER BY inv.actualizado_el DESC
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query, [idCentroSalud]);
    return rows;
  }

  /**
   * Confirma el arribo en cadena de frío de un despacho subregional en el Centro de Salud,
   * incorporando las dosis a inventario_centro_salud y auditando RECEPCION_EN_CENTRO.
   */
  public async confirmarRecepcionDespachoEnCentro(
    payload: IConfirmarRecepcionCentroPayload
  ): Promise<boolean> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [detalles] = await connection.execute<RowDataPacket[]>(
        `SELECT dd.id_lote, dd.cantidad_despachada
         FROM detalle_distribucion_centro dd
         INNER JOIN distribuciones_subregion_centro d ON d.id_distribucion = dd.id_distribucion
         WHERE d.id_distribucion = ? AND d.id_centro_salud = ? AND d.estatus IN ('PROGRAMADA', 'EN_TRANSITO')
         FOR UPDATE`,
        [payload.idDistribucion, payload.idCentroSalud]
      );

      if (detalles.length === 0) {
        throw new Error('La orden de distribución no existe o ya fue recibida previamente.');
      }

      await connection.execute(
        `UPDATE distribuciones_subregion_centro
         SET estatus = 'RECIBIDA',
             id_usuario_recibe = ?,
             fecha_recepcion = CURRENT_TIMESTAMP
         WHERE id_distribucion = ?`,
        [payload.idUsuarioRecibe, payload.idDistribucion]
      );

      for (const det of detalles) {
        const idLote = Number(det.id_lote);
        const cant = Number(det.cantidad_despachada);

        await connection.execute(
          `UPDATE detalle_distribucion_centro
           SET cantidad_recibida = ?, temperatura_transporte_c = ?
           WHERE id_distribucion = ? AND id_lote = ?`,
          [cant, payload.temperaturaArriboC, payload.idDistribucion, idLote]
        );

        await connection.execute(
          `INSERT INTO inventario_centro_salud
           (id_centro_salud, id_lote, cantidad_recibida, cantidad_disponible, stock_minimo_alerta)
           VALUES (?, ?, ?, ?, 50)
           ON DUPLICATE KEY UPDATE
             cantidad_recibida = cantidad_recibida + VALUES(cantidad_recibida),
             cantidad_disponible = cantidad_disponible + VALUES(cantidad_disponible),
             fecha_ultima_recepcion = CURRENT_TIMESTAMP`,
          [payload.idCentroSalud, idLote, cant, cant]
        );

        await connection.execute(
          `INSERT INTO movimientos_inventario
           (tipo_movimiento, id_lote, id_centro_salud, id_distribucion, cantidad, id_usuario_responsable, observaciones)
           VALUES ('RECEPCION_EN_CENTRO', ?, ?, ?, ?, ?, ?)`,
          [
            idLote,
            payload.idCentroSalud,
            payload.idDistribucion,
            cant,
            payload.idUsuarioRecibe,
            `Recepción conforme en Centro de Salud (${payload.temperaturaArriboC} °C)`
          ]
        );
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
