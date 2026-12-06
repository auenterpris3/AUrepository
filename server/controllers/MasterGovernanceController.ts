// server/controllers/MasterGovernanceController.ts

import { MppsRequestModel, EstatusSolicitudMpps } from '../models/MppsRequestModel.js';
import { UserModel } from '../models/UserModel.js';
import { IHttpRequest, IHttpResponse } from '../types/http.js';

export interface IDictaminarOficioBody {
  estatus: 'APROBADA_TOTAL' | 'APROBADA_PARCIAL' | 'RECHAZADA';
  observacionesMpps: string;
  aprobacionesPorVacuna?: Array<{ idVacuna: number; cantidadAprobada: number }> | undefined;
}

export class MasterGovernanceController {
  private userModel: UserModel;
  private mppsRequestModel: MppsRequestModel;

  constructor(userModel: UserModel, mppsRequestModel: MppsRequestModel) {
    this.userModel = userModel;
    this.mppsRequestModel = mppsRequestModel;
  }

  /**
   * Vista asociada: client/src/pages/master/national-dashboard.html
   * Consolida las macro-estadísticas nacionales y la bitácora forense en tiempo real.
   */
  public async obtenerDashboardNacional(req: IHttpRequest, res: IHttpResponse): Promise<void> {
    try {
      const [indicadores, bitacoraAuditoria] = await Promise.all([
        this.userModel.obtenerMacroEstadisticasNacionales(),
        this.userModel.listarAuditoriaForense(30)
      ]);

      res.status(200).json({
        ok: true,
        mensaje: 'Panel de Gobernanza y Macro-Estadísticas cargado exitosamente.',
        datos: {
          indicadores,
          bitacoraAuditoria
        }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al consultar las macro-estadísticas nacionales.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/master/settings.html
   */
  public async obtenerCatalogosMaestros(_req: IHttpRequest, res: IHttpResponse): Promise<void> {
    try {
      const catalogoVacunas = await this.userModel.listarCatalogoVacunas();
      res.status(200).json({
        ok: true,
        mensaje: 'Catálogo Nacional de Inmunobiológicos (PAI) obtenido.',
        datos: { catalogoVacunas }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al obtener los catálogos maestros.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/master/mpps-approvals.html
   * Regla 1: Bandeja central donde el Ente Maestro (MPPS) audita los Oficios Escritos Subregionales.
   */
  public async listarBandejaOficiosMpps(
    req: IHttpRequest<Record<string, never>, Record<string, string>, { estatus?: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const estatus = req.query.estatus as EstatusSolicitudMpps | undefined;
      const solicitudes = await this.mppsRequestModel.listarBandejaNacionalMpps(estatus);

      res.status(200).json({
        ok: true,
        mensaje: 'Bandeja nacional de oficios escritos subregionales cargada.',
        datos: { solicitudes }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al consultar la bandeja central del MPPS.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/master/mpps-approvals.html
   * Emite el dictamen oficial del MPPS habilitando la recepción física de lotes en la Subregión.
   */
  public async dictaminarOficioSubregional(
    req: IHttpRequest<IDictaminarOficioBody, { idSolicitud: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      if (req.user && req.user.codigoRol !== 'MASTER') {
        res.status(403).json({
          ok: false,
          mensaje: 'Solo el Ente Maestro (MASTER / MPPS) está facultado para dictaminar oficios subregionales.'
        });
        return;
      }

      const idSolicitudMpps = Number(req.params.idSolicitud);
      const { estatus, observacionesMpps, aprobacionesPorVacuna } = req.body;

      if (!idSolicitudMpps || !estatus || !observacionesMpps?.trim()) {
        res.status(400).json({
          ok: false,
          mensaje: 'Debe indicar un ID de solicitud válido, el dictamen y las observaciones oficiales del MPPS.'
        });
        return;
      }

      await this.mppsRequestModel.dictaminarSolicitudMpps({
        idSolicitudMpps,
        estatus,
        observacionesMpps: observacionesMpps.trim(),
        aprobacionesPorVacuna
      });

      await this.userModel.registrarEventoAuditoria({
        codigoEvento: `LOG-MPPS-${Date.now().toString().slice(-5)}`,
        idUsuario: req.user?.idUsuario ?? null,
        rolEnEvento: 'MASTER',
        accionEjecutada: `Dictamen ${estatus} emitido sobre solicitud MPPS #${idSolicitudMpps}`,
        direccionIp: req.ip ?? '127.0.0.1',
        detalles: observacionesMpps.trim()
      });

      res.status(200).json({
        ok: true,
        mensaje: `Dictamen ${estatus} registrado exitosamente por el Ente Maestro.`
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al dictaminar el oficio subregional.',
        errores: [(error as Error).message]
      });
    }
  }
}
