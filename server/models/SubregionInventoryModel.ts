// server/models/SubregionInventoryModel.ts

import { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export interface IExistenciasSubregionRow extends RowDataPacket {
  id_subregion: number;
  codigo_subregion: string;
  subregion: string;
  id_vacuna: number;
  codigo_vacuna: string;
  vacuna: string;
  lotes_activos: number;
  total_disponible: number;
  total_reservado: number;
  umbral_alerta_total: number;
  proximo_vencimiento: Date | null;
  requiere_reabastecimiento_macro: boolean;
}

export type TipoMovimientoKardex =
  | 'INGRESO_MPPS'
  | 'DESPACHO_A_CENTRO'
  | 'RECEPCION_EN_CENTRO'
  | 'APLICACION_DOSIS'
  | 'DEVOLUCION_A_SUBREGION'
  | 'MERMA_CADENA_FRIO'
  | 'BAJA_VENCIMIENTO'
  | 'AJUSTE_INVENTARIO';

export interface IRegistrarIngresoMppsPayload {
  idSubregion: number;
  idSolicitudMpps?: number | null | undefined;
  codigoLote: string;
  idVacuna: number;
  fabricante: string;
  fechaFabricacion?: string | null | undefined;
  fechaVencimiento: string;
  temperaturaMinC: number;
  temperaturaMaxC: number;
  ubicacionAlmacen: string;
  cantidadIngresada: number;
  stockMinimoAlerta: number;
  idUsuarioResponsable: number;
  observaciones?: string | undefined;
}

export interface IAuditarExistenciaPayload {
  idSubregion: number;
  idLote: number;
  tipoOperacion: 'AJUSTE_INVENTARIO' | 'MERMA_CADENA_FRIO' | 'CAMBIO_CUARENTENA';
  cantidadReferencia?: number | undefined;
  idUsuarioResponsable: number;
  observaciones: string;
}

export class SubregionInventoryModel {
  private db: Pool;

  constructor(databasePool: Pool) {
    this.db = databasePool;
  }

  public async obtenerStockPorSubregionYVacuna(
    idSubregion: number,
    idVacuna: number
  ): Promise<IExistenciasSubregionRow | null> {
    const query = `
      SELECT *
      FROM vw_existencias_subregion
      WHERE id_subregion = ? AND id_vacuna = ?
    `;

    const [rows] = await this.db.execute<IExistenciasSubregionRow[]>(query, [
      idSubregion,
      idVacuna
    ]);
    return rows[0] ?? null;
  }

  public async listarLotesInventarioSubregion(
    idSubregion: number,
    filtro: 'TODOS' | 'CRITICO' | 'CUARENTENA' = 'TODOS'
  ): Promise<RowDataPacket[]> {
    let condicionExtra = '';
    if (filtro === 'CRITICO') {
      condicionExtra = 'AND inv.cantidad_disponible <= inv.stock_minimo_alerta';
    } else if (filtro === 'CUARENTENA') {
      condicionExtra = "AND l.estatus_lote = 'CUARENTENA'";
    }

    const query = `
      SELECT
        inv.id_inventario_subregion,
        inv.id_subregion,
        l.id_lote,
        l.codigo_lote,
        v.id_vacuna,
        v.codigo_vacuna,
        v.nombre AS vacuna,
        l.fabricante,
        l.fecha_vencimiento,
        l.temperatura_min_c,
        l.temperatura_max_c,
        l.estatus_lote,
        inv.ubicacion_almacen,
        inv.cantidad_recibida,
        inv.cantidad_disponible,
        inv.cantidad_reservada,
        inv.stock_minimo_alerta,
        inv.actualizado_el
      FROM inventario_subregion inv
      INNER JOIN lotes_vacunas l ON l.id_lote = inv.id_lote
      INNER JOIN vacunas v ON v.id_vacuna = l.id_vacuna
      WHERE inv.id_subregion = ? ${condicionExtra}
      ORDER BY inv.actualizado_el DESC
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query, [idSubregion]);
    return rows;
  }

  /**
   * Regla 2 (Control de Inventario Subregional):
   * Incorpora físicamente un lote aprobado por el MPPS, actualiza inventario_subregion
   * y deja rastro auditable INGRESO_MPPS en movimientos_inventario.
   */
  public async registrarIngresoMpps(payload: IRegistrarIngresoMppsPayload): Promise<number> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      // 1. Obtener o crear el registro en el maestro lotes_vacunas
      const [loteExistente] = await connection.execute<RowDataPacket[]>(
        `SELECT id_lote FROM lotes_vacunas WHERE codigo_lote = ?`,
        [payload.codigoLote]
      );

      let idLote: number;
      if (loteExistente[0]) {
        idLote = Number(loteExistente[0].id_lote);
      } else {
        const [nuevoLote] = await connection.execute<ResultSetHeader>(
          `INSERT INTO lotes_vacunas
           (codigo_lote, id_vacuna, fabricante, fecha_fabricacion, fecha_vencimiento,
            temperatura_min_c, temperatura_max_c, estatus_lote)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVO')`,
          [
            payload.codigoLote,
            payload.idVacuna,
            payload.fabricante,
            payload.fechaFabricacion ?? null,
            payload.fechaVencimiento,
            payload.temperaturaMinC,
            payload.temperaturaMaxC
          ]
        );
        idLote = nuevoLote.insertId;
      }

      // 2. Upsert en inventario_subregion
      await connection.execute(
        `INSERT INTO inventario_subregion
         (id_subregion, id_lote, ubicacion_almacen, cantidad_recibida,
          cantidad_disponible, cantidad_reservada, stock_minimo_alerta)
         VALUES (?, ?, ?, ?, ?, 0, ?)
         ON DUPLICATE KEY UPDATE
           ubicacion_almacen = VALUES(ubicacion_almacen),
           cantidad_recibida = cantidad_recibida + VALUES(cantidad_recibida),
           cantidad_disponible = cantidad_disponible + VALUES(cantidad_disponible),
           stock_minimo_alerta = VALUES(stock_minimo_alerta),
           fecha_ultimo_ingreso = CURRENT_TIMESTAMP`,
        [
          payload.idSubregion,
          idLote,
          payload.ubicacionAlmacen,
          payload.cantidadIngresada,
          payload.cantidadIngresada,
          payload.stockMinimoAlerta
        ]
      );

      // 3. Si proviene de una solicitud formal MPPS, actualizar cantidad_recibida y estatus
      if (payload.idSolicitudMpps) {
        await connection.execute(
          `UPDATE detalle_solicitud_mpps
           SET cantidad_recibida = cantidad_recibida + ?
           WHERE id_solicitud_mpps = ? AND id_vacuna = ?`,
          [payload.cantidadIngresada, payload.idSolicitudMpps, payload.idVacuna]
        );

        await connection.execute(
          `UPDATE solicitudes_reabastecimiento_mpps
           SET estatus = 'RECIBIDA'
           WHERE id_solicitud_mpps = ?`,
          [payload.idSolicitudMpps]
        );
      }

      // 4. Registrar asiento forense en movimientos_inventario (Kardex)
      const [kardexResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO movimientos_inventario
         (tipo_movimiento, id_lote, id_subregion, id_solicitud_mpps,
          cantidad, id_usuario_responsable, observaciones)
         VALUES ('INGRESO_MPPS', ?, ?, ?, ?, ?, ?)`,
        [
          idLote,
          payload.idSubregion,
          payload.idSolicitudMpps ?? null,
          payload.cantidadIngresada,
          payload.idUsuarioResponsable,
          payload.observaciones ?? 'Recepción física conforme de lote aprobado por el MPPS'
        ]
      );

      await connection.commit();
      return kardexResult.insertId;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  /**
   * Regla 2 (Actualización y Auditoría Física):
   * Ejecuta arqueos de conteo físico, mermas de cadena de frío o cuarentena de lotes
   * dejando trazabilidad obligatoria en el Kardex.
   */
  public async auditarExistenciaFisica(
    payload: IAuditarExistenciaPayload
  ): Promise<{ variacionAplicada: number; nuevoEstatusLote: string }> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [invRows] = await connection.execute<RowDataPacket[]>(
        `SELECT inv.cantidad_disponible, l.estatus_lote
         FROM inventario_subregion inv
         INNER JOIN lotes_vacunas l ON l.id_lote = inv.id_lote
         WHERE inv.id_subregion = ? AND inv.id_lote = ?
         FOR UPDATE`,
        [payload.idSubregion, payload.idLote]
      );

      const actual = invRows[0];
      if (!actual) {
        throw new Error('El lote indicado no está registrado en el inventario de esta Subregión.');
      }

      const saldoActual = Number(actual.cantidad_disponible);
      let variacion = 0;
      let nuevoEstatus = String(actual.estatus_lote);
      let tipoKardex: TipoMovimientoKardex = 'AJUSTE_INVENTARIO';

      if (payload.tipoOperacion === 'AJUSTE_INVENTARIO') {
        const conteoFisico = Number(payload.cantidadReferencia ?? saldoActual);
        variacion = conteoFisico - saldoActual;
        if (variacion === 0) {
          throw new Error('El conteo físico coincide exactamente con el saldo actual; no hay diferencia que ajustar.');
        }
        await connection.execute(
          `UPDATE inventario_subregion
           SET cantidad_disponible = ?
           WHERE id_subregion = ? AND id_lote = ?`,
          [conteoFisico, payload.idSubregion, payload.idLote]
        );
      } else if (payload.tipoOperacion === 'MERMA_CADENA_FRIO') {
        const merma = Number(payload.cantidadReferencia ?? 0);
        if (merma <= 0 || merma > saldoActual) {
          throw new Error('La cantidad en merma debe ser mayor a 0 y no exceder el stock disponible.');
        }
        variacion = -merma;
        tipoKardex = 'MERMA_CADENA_FRIO';
        await connection.execute(
          `UPDATE inventario_subregion
           SET cantidad_disponible = cantidad_disponible - ?
           WHERE id_subregion = ? AND id_lote = ?`,
          [merma, payload.idSubregion, payload.idLote]
        );
      } else if (payload.tipoOperacion === 'CAMBIO_CUARENTENA') {
        nuevoEstatus = nuevoEstatus === 'CUARENTENA' ? 'ACTIVO' : 'CUARENTENA';
        await connection.execute(
          `UPDATE lotes_vacunas SET estatus_lote = ? WHERE id_lote = ?`,
          [nuevoEstatus, payload.idLote]
        );
      }

      // En schema.sql movimientos_inventario exige cantidad <> 0; para cambios de estado sin variación de dosis se audita en auditoria_seguridad o ajuste nominal si variacion !== 0
      if (variacion !== 0) {
        await connection.execute(
          `INSERT INTO movimientos_inventario
           (tipo_movimiento, id_lote, id_subregion, cantidad, id_usuario_responsable, observaciones)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            tipoKardex,
            payload.idLote,
            payload.idSubregion,
            variacion,
            payload.idUsuarioResponsable,
            payload.observaciones
          ]
        );
      }

      await connection.commit();
      return { variacionAplicada: variacion, nuevoEstatusLote: nuevoEstatus };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  public async listarKardexSubregion(
    idSubregion: number,
    tipoMovimiento?: TipoMovimientoKardex
  ): Promise<RowDataPacket[]> {
    const params: Array<number | string> = [idSubregion];
    let filtroSql = '';
    if (tipoMovimiento) {
      filtroSql = 'AND m.tipo_movimiento = ?';
      params.push(tipoMovimiento);
    }

    const query = `
      SELECT
        m.id_movimiento,
        m.fecha_movimiento,
        m.tipo_movimiento,
        l.codigo_lote,
        v.nombre AS vacuna,
        m.cantidad,
        m.id_solicitud_mpps,
        m.id_distribucion,
        u.username AS auditor_responsable,
        m.observaciones
      FROM movimientos_inventario m
      INNER JOIN lotes_vacunas l ON l.id_lote = m.id_lote
      INNER JOIN vacunas v ON v.id_vacuna = l.id_vacuna
      INNER JOIN usuarios u ON u.id_usuario = m.id_usuario_responsable
      WHERE m.id_subregion = ? ${filtroSql}
      ORDER BY m.fecha_movimiento DESC
      LIMIT 100
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query, params);
    return rows;
  }
}
