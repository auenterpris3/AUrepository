// server/controllers/MppsRequestController.ts

import {
  MppsRequestModel,
  IRenglonBiologicoMpps
} from '../models/MppsRequestModel.js';
import { UserModel } from '../models/UserModel.js';
import { IHttpRequest, IHttpResponse } from '../types/http.js';

export interface IEmitirOficioMppsBody {
  numeroOficio: string;
  idSubregion: number;
  idUsuarioEmisor: number;
  periodoCoberturaInicio: string;
  periodoCoberturaFin: string;
  justificacionNecesidad: string;
  documentoEscritoUrl: string;
  renglones: IRenglonBiologicoMpps[];
}

export class MppsRequestController {
  private mppsRequestModel: MppsRequestModel;
  private userModel: UserModel;

  constructor(mppsRequestModel: MppsRequestModel, userModel: UserModel) {
    this.mppsRequestModel = mppsRequestModel;
    this.userModel = userModel;
  }

  /**
   * Vista asociada: client/src/pages/subregion/mpps-requests.html
   * Regla de Negocio 1 (Mecanismo de Solicitud Centralizada):
   * Valida que la requisición provenga exclusivamente de una Subregión (nunca directamente
   * de un Centro de Salud), exige número de oficio formal, sustento escrito en PDF y volúmenes válidos.
   */
  public async emitirOficioEscritoMpps(
    req: IHttpRequest<IEmitirOficioMppsBody>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      if (req.user && req.user.codigoRol !== 'SUBREGION' && req.user.codigoRol !== 'MASTER') {
        res.status(403).json({
          ok: false,
          mensaje:
            'Regla de Solicitud Centralizada: Los Centros de Salud no pueden solicitar directamente al MPPS; solo las Subregiones Sanitarias emiten oficios formales.'
        });
        return;
      }

      const {
        numeroOficio,
        idSubregion,
        idUsuarioEmisor,
        periodoCoberturaInicio,
        periodoCoberturaFin,
        justificacionNecesidad,
        documentoEscritoUrl,
        renglones
      } = req.body;

      if (!numeroOficio?.trim() || !idSubregion || !idUsuarioEmisor) {
        res.status(400).json({
          ok: false,
          mensaje: 'El Número de Oficio formal y la jurisdicción subregional son obligatorios.'
        });
        return;
      }

      if (!documentoEscritoUrl?.trim() || !documentoEscritoUrl.toLowerCase().endsWith('.pdf')) {
        res.status(400).json({
          ok: false,
          mensaje:
            'Toda solicitud centralizada al MPPS debe respaldarse con el soporte escrito formal firmado en formato PDF.'
        });
        return;
      }

      if (periodoCoberturaFin < periodoCoberturaInicio) {
        res.status(400).json({
          ok: false,
          mensaje: 'La fecha de fin de cobertura no puede ser anterior a la fecha de inicio.'
        });
        return;
      }

      if (!Array.isArray(renglones) || renglones.length === 0) {
        res.status(400).json({
          ok: false,
          mensaje: 'El oficio escrito debe especificar los volúmenes requeridos de al menos un biológico.'
        });
        return;
      }

      const volumenInvalido = renglones.some(r => !r.idVacuna || r.cantidadSolicitada <= 0);
      if (volumenInvalido) {
        res.status(400).json({
          ok: false,
          mensaje: 'Todos los renglones biológicos deben tener un volumen solicitado mayor a cero.'
        });
        return;
      }

      const codigoSolicitud = `SOL-MPPS-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
      const fechaEmision = new Date().toISOString().slice(0, 10);

      const idSolicitudMpps = await this.mppsRequestModel.emitirSolicitudEscritaMpps({
        codigoSolicitud,
        numeroOficio: numeroOficio.trim().toUpperCase(),
        idSubregion,
        idUsuarioEmisor,
        fechaEmision,
        periodoCoberturaInicio,
        periodoCoberturaFin,
        justificacionNecesidad: justificacionNecesidad.trim(),
        documentoEscritoUrl: documentoEscritoUrl.trim(),
        renglones
      });

      await this.userModel.registrarEventoAuditoria({
        codigoEvento: `LOG-OF-${Date.now().toString().slice(-5)}`,
        idUsuario: idUsuarioEmisor,
        rolEnEvento: 'SUBREGION',
        accionEjecutada: `Radicación de Oficio Escrito Formal ${numeroOficio.trim().toUpperCase()} ante el MPPS`,
        direccionIp: req.ip ?? '127.0.0.1'
      });

      res.status(201).json({
        ok: true,
        mensaje: `Solicitud Escrita Formal ${numeroOficio.trim().toUpperCase()} radicada exitosamente ante el MPPS.`,
        datos: { idSolicitudMpps, codigoSolicitud }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al radicar el oficio escrito ante el MPPS.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/subregion/mpps-requests.html
   */
  public async listarOficiosPorSubregion(
    req: IHttpRequest<Record<string, never>, { idSubregion: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const idSubregion = Number(req.params.idSubregion);
      if (!idSubregion) {
        res.status(400).json({ ok: false, mensaje: 'Identificador de Subregión inválido.' });
        return;
      }

      const oficios = await this.mppsRequestModel.listarSolicitudesPorSubregion(idSubregion);
      res.status(200).json({
        ok: true,
        mensaje: 'Historial de solicitudes escritas al MPPS obtenido.',
        datos: { oficios }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al consultar las solicitudes escritas de la Subregión.',
        errores: [(error as Error).message]
      });
    }
  }
}
