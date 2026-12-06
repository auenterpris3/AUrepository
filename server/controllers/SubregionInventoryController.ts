// server/controllers/SubregionInventoryController.ts

import crypto from 'node:crypto';
import {
  SubregionInventoryModel,
  IRegistrarIngresoMppsPayload,
  IAuditarExistenciaPayload,
  TipoMovimientoKardex
} from '../models/SubregionInventoryModel.js';
import { UserModel, IAdscribirPersonalPayload } from '../models/UserModel.js';
import { IHttpRequest, IHttpResponse } from '../types/http.js';

export class SubregionInventoryController {
  private inventoryModel: SubregionInventoryModel;
  private userModel: UserModel;

  constructor(inventoryModel: SubregionInventoryModel, userModel: UserModel) {
    this.inventoryModel = inventoryModel;
    this.userModel = userModel;
  }

  /**
   * Vista asociada: client/src/pages/subregion/inventory.html
   * Regla 2: Consulta existencias físicas por lote, KPIs de cámara fría y el Kardex auditable.
   */
  public async obtenerPanelInventarioSubregional(
    req: IHttpRequest<
      Record<string, never>,
      { idSubregion: string },
      { filtroLote?: string; tipoKardex?: string }
    >,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const idSubregion = Number(req.params.idSubregion);
      if (!idSubregion) {
        res.status(400).json({ ok: false, mensaje: 'ID de Subregión inválido.' });
        return;
      }

      const filtroLote =
        (req.query.filtroLote as 'TODOS' | 'CRITICO' | 'CUARENTENA' | undefined) ?? 'TODOS';
      const tipoKardex = req.query.tipoKardex as TipoMovimientoKardex | undefined;

      const [lotes, kardex] = await Promise.all([
        this.inventoryModel.listarLotesInventarioSubregion(idSubregion, filtroLote),
        this.inventoryModel.listarKardexSubregion(idSubregion, tipoKardex)
      ]);

      const kpis = lotes.reduce(
        (acc, row) => {
          const disp = Number(row.cantidad_disponible ?? 0);
          const resv = Number(row.cantidad_reservada ?? 0);
          const min = Number(row.stock_minimo_alerta ?? 0);
          const activo = String(row.estatus_lote) === 'ACTIVO';

          if (activo) {
            acc.existenciaLibreTotal += disp;
            acc.lotesVigentes += 1;
          }
          acc.dosisReservadas += resv;
          if (disp <= min) {
            acc.alertasStockCritico += 1;
          }
          return acc;
        },
        {
          existenciaLibreTotal: 0,
          dosisReservadas: 0,
          lotesVigentes: 0,
          alertasStockCritico: 0
        }
      );

      res.status(200).json({
        ok: true,
        mensaje: 'Inventario físico y Kardex subregional cargados.',
        datos: { kpis, lotes, kardex }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al cargar el inventario subregional.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/subregion/inventory.html
   * Regla 2: Registra la recepción física de lotes aprobados por el organismo central (MPPS).
   */
  public async registrarRecepcionLoteMpps(
    req: IHttpRequest<IRegistrarIngresoMppsPayload>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;

      if (!payload.idSubregion || !payload.codigoLote?.trim() || !payload.idVacuna) {
        res.status(400).json({
          ok: false,
          mensaje: 'Subregión, código de lote y biológico son obligatorios.'
        });
        return;
      }

      if (payload.cantidadIngresada <= 0) {
        res.status(400).json({
          ok: false,
          mensaje: 'La cantidad física ingresada debe ser mayor a cero.'
        });
        return;
      }

      if (payload.temperaturaMaxC < payload.temperaturaMinC) {
        res.status(400).json({
          ok: false,
          mensaje: 'El rango térmico de cadena de frío es inválido (Temp. Máx < Temp. Mín).'
        });
        return;
      }

      const hoy = new Date().toISOString().slice(0, 10);
      if (payload.fechaVencimiento <= hoy) {
        res.status(400).json({
          ok: false,
          mensaje: 'No se permite ingresar al almacén subregional un lote vencido.'
        });
        return;
      }

      const idMovimiento = await this.inventoryModel.registrarIngresoMpps({
        ...payload,
        codigoLote: payload.codigoLote.trim().toUpperCase()
      });

      await this.userModel.registrarEventoAuditoria({
        codigoEvento: `LOG-INV-${Date.now().toString().slice(-5)}`,
        idUsuario: payload.idUsuarioResponsable,
        rolEnEvento: 'SUBREGION',
        accionEjecutada: `Recepción de lote ${payload.codigoLote.trim().toUpperCase()} (+${payload.cantidadIngresada} dosis)`,
        direccionIp: req.ip ?? '127.0.0.1'
      });

      res.status(201).json({
        ok: true,
        mensaje: `Lote ${payload.codigoLote.trim().toUpperCase()} incorporado y auditado en Kardex.`,
        datos: { idMovimiento }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al registrar el lote recibido del MPPS.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/subregion/inventory.html
   * Regla 2: Ejecuta arqueo físico, ajuste de inventario, merma térmica o cuarentena.
   */
  public async auditarYActualizarExistencias(
    req: IHttpRequest<IAuditarExistenciaPayload>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;

      if (!payload.idSubregion || !payload.idLote || !payload.observaciones?.trim()) {
        res.status(400).json({
          ok: false,
          mensaje: 'Toda actualización o auditoría física exige acta/observación técnica firmada.'
        });
        return;
      }

      const resultado = await this.inventoryModel.auditarExistenciaFisica({
        ...payload,
        observaciones: payload.observaciones.trim()
      });

      await this.userModel.registrarEventoAuditoria({
        codigoEvento: `LOG-AUD-${Date.now().toString().slice(-5)}`,
        idUsuario: payload.idUsuarioResponsable,
        rolEnEvento: 'SUBREGION',
        accionEjecutada: `Auditoría física (${payload.tipoOperacion}) en lote ID #${payload.idLote}`,
        direccionIp: req.ip ?? '127.0.0.1',
        detalles: payload.observaciones.trim()
      });

      res.status(200).json({
        ok: true,
        mensaje: 'Actualización física aplicada y registrada en la bitácora de auditoría.',
        datos: resultado
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'No se pudo aplicar el ajuste de auditoría sobre el lote.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vistas asociadas:
   * - client/src/pages/subregion/audit-view.html
   * - client/src/pages/subregion/create_health-center.html
   */
  public async listarPersonalSubregion(
    req: IHttpRequest<Record<string, never>, { idSubregion: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const idSubregion = Number(req.params.idSubregion);
      const personal = await this.userModel.listarPersonalPorSubregion(idSubregion);
      res.status(200).json({
        ok: true,
        mensaje: 'Nómina sanitaria subregional obtenida.',
        datos: { personal }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al listar el personal asignado a la Subregión.',
        errores: [(error as Error).message]
      });
    }
  }

  public async adscribirPersonalSanitario(
    req: IHttpRequest<Omit<IAdscribirPersonalPayload, 'passwordHash'> & { passwordTemporal: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const { passwordTemporal, ...resto } = req.body;
      if (!resto.cedula || !resto.primerNombre || !resto.primerApellido || !resto.correo) {
        res.status(400).json({
          ok: false,
          mensaje: 'Complete los datos obligatorios del funcionario sanitario.'
        });
        return;
      }

      const passwordHash = crypto
        .createHash('sha256')
        .update(passwordTemporal || resto.cedula)
        .digest('hex');

      const creado = await this.userModel.adscribirPersonalYUsuario({
        ...resto,
        passwordHash
      });

      res.status(201).json({
        ok: true,
        mensaje: `Personal sanitario ${resto.primerNombre} ${resto.primerApellido} adscrito con éxito.`,
        datos: creado
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al adscribir el nuevo personal sanitario.',
        errores: [(error as Error).message]
      });
    }
  }
}
