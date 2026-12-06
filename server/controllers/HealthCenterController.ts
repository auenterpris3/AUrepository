// server/controllers/HealthCenterController.ts

import {
  CenterRequestModel,
  ICapturaPeticionCentroPayload,
  IConfirmarRecepcionCentroPayload
} from '../models/CenterRequestModel.js';
import {
  PatientRecordModel,
  IRegistrarPacientePayload,
  IRegistrarDosisPayload,
  IEmitirCertificadoPayload
} from '../models/PatientRecordModel.js';
import { UserModel } from '../models/UserModel.js';
import { IHttpRequest, IHttpResponse } from '../types/http.js';

export class HealthCenterController {
  private patientModel: PatientRecordModel;
  private centerRequestModel: CenterRequestModel;
  private userModel: UserModel;

  constructor(
    patientModel: PatientRecordModel,
    centerRequestModel: CenterRequestModel,
    userModel: UserModel
  ) {
    this.patientModel = patientModel;
    this.centerRequestModel = centerRequestModel;
    this.userModel = userModel;
  }

  /**
   * Vista asociada: client/src/pages/health-center/health-center_2.html
   * Registra un nuevo ciudadano/vacunado vinculándolo a su parroquia de residencia.
   */
  public async registrarPaciente(
    req: IHttpRequest<IRegistrarPacientePayload>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;
      if (
        !payload.cedula?.trim() ||
        !payload.primerNombre?.trim() ||
        !payload.primerApellido?.trim() ||
        !payload.fechaNacimiento ||
        !payload.grupoSanguineo
      ) {
        res.status(400).json({
          ok: false,
          mensaje: 'Cédula, nombres, apellidos, fecha de nacimiento y grupo sanguíneo son obligatorios.'
        });
        return;
      }

      const idPaciente = await this.patientModel.registrarPaciente({
        ...payload,
        cedula: payload.cedula.trim().toUpperCase()
      });

      res.status(201).json({
        ok: true,
        mensaje: `Paciente ${payload.primerNombre} ${payload.primerApellido} registrado exitosamente.`,
        datos: { idPaciente }
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'Error al registrar al paciente en el padrón sanitario.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vistas asociadas:
   * - client/src/pages/health-center/health-center.html (Consulta clínica)
   * - client/src/pages/vac-card.html (Portal Público Ciudadano)
   */
  public async consultarEsquemaVacunacion(
    req: IHttpRequest<Record<string, never>, { cedula: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const cedula = req.params.cedula?.trim().toUpperCase();
      if (!cedula) {
        res.status(400).json({ ok: false, mensaje: 'Debe indicar un número de cédula válido.' });
        return;
      }

      const expediente = await this.patientModel.consultarFichaYEsquemaPorCedula(cedula);
      if (!expediente) {
        res.status(404).json({
          ok: false,
          mensaje: `No se encontró registro de inmunización para la cédula ${cedula}.`
        });
        return;
      }

      res.status(200).json({
        ok: true,
        mensaje: 'Expediente nacional de inmunización localizado.',
        datos: expediente
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al consultar el esquema de vacunación.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/health-center/health-center.html
   * Registra una dosis aplicada descontando simultáneamente del lote local del Centro de Salud.
   */
  public async aplicarDosisVacuna(
    req: IHttpRequest<IRegistrarDosisPayload>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;
      if (
        !payload.idPaciente ||
        !payload.idVacuna ||
        !payload.idLote ||
        !payload.idCentroSalud ||
        payload.numeroDosis <= 0
      ) {
        res.status(400).json({
          ok: false,
          mensaje: 'Paciente, biológico, lote local, centro de salud y número de dosis son requeridos.'
        });
        return;
      }

      const idDosisAplicada = await this.patientModel.registrarDosisAplicada(payload);

      res.status(201).json({
        ok: true,
        mensaje: `Dosis #${payload.numeroDosis} registrada y descontada del refrigerador local.`,
        datos: { idDosisAplicada }
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'No fue posible registrar la aplicación de la dosis.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/health-center/health-center-gente.html
   * Emite un Certificado de Salud Ocupacional adjuntando pruebas de laboratorio obligatorias.
   */
  public async emitirCertificadoSalud(
    req: IHttpRequest<Omit<IEmitirCertificadoPayload, 'codigoCertificado'>>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;
      if (
        !payload.idPaciente ||
        !payload.idMedicoExaminador ||
        !payload.idCentroSalud ||
        !payload.ocupacionPuesto?.trim()
      ) {
        res.status(400).json({
          ok: false,
          mensaje: 'Paciente, médico examinador, centro de salud y ocupación son obligatorios.'
        });
        return;
      }

      if (payload.fechaVencimiento < payload.fechaEmision) {
        res.status(400).json({
          ok: false,
          mensaje: 'La fecha de vencimiento del certificado no puede ser menor a su emisión.'
        });
        return;
      }

      const codigoCertificado = `CERT-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

      const idCertificado = await this.patientModel.emitirCertificadoSalud({
        ...payload,
        codigoCertificado
      });

      await this.userModel.registrarEventoAuditoria({
        codigoEvento: `LOG-CERT-${Date.now().toString().slice(-5)}`,
        idUsuario: req.user?.idUsuario ?? null,
        rolEnEvento: req.user?.codigoRol ?? 'COORDINADOR_CS',
        accionEjecutada: `Emisión de Certificado Médico ${codigoCertificado}`,
        direccionIp: req.ip ?? '127.0.0.1'
      });

      res.status(201).json({
        ok: true,
        mensaje: `Certificado de Salud ${codigoCertificado} emitido exitosamente.`,
        datos: { idCertificado, codigoCertificado }
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'Error al emitir el Certificado de Salud.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/health-center/center-inventory.html
   * Consulta las existencias en el refrigerador local del Centro de Salud.
   */
  public async obtenerInventarioLocal(
    req: IHttpRequest<Record<string, never>, { idCentroSalud: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const idCentroSalud = Number(req.params.idCentroSalud);
      if (!idCentroSalud) {
        res.status(400).json({ ok: false, mensaje: 'ID de Centro de Salud inválido.' });
        return;
      }

      const lotesLocales = await this.centerRequestModel.listarStockCentroSalud(idCentroSalud);
      res.status(200).json({
        ok: true,
        mensaje: 'Existencias del refrigerador local consultadas.',
        datos: { lotesLocales }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error al consultar el inventario local del Centro de Salud.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/health-center/center-inventory.html
   * Canal digital interno Micro (Centro de Salud -> Subregión competente).
   */
  public async emitirPeticionDigitalMicro(
    req: IHttpRequest<Omit<ICapturaPeticionCentroPayload, 'codigoPeticion'>>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;
      if (!payload.idCentroSalud || !payload.idSubregion || payload.cantidadSolicitada <= 0) {
        res.status(400).json({
          ok: false,
          mensaje: 'Centro solicitante, Subregión competente y dosis mayores a cero son requeridos.'
        });
        return;
      }

      const codigoPeticion = `PET-CS-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

      const idPeticion = await this.centerRequestModel.crearPeticionCentro({
        ...payload,
        codigoPeticion
      });

      res.status(201).json({
        ok: true,
        mensaje: `Petición digital ${codigoPeticion} radicada ante la Subregión para análisis demográfico.`,
        datos: { idPeticion, codigoPeticion }
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'No fue posible radicar la petición digital ante la Subregión.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/health-center/center-inventory.html
   * Confirma el arribo físico de una orden de distribución subregional en el Centro de Salud.
   */
  public async confirmarRecepcionDespachoSubregional(
    req: IHttpRequest<Omit<IConfirmarRecepcionCentroPayload, 'idDistribucion'>, { idDistribucion: string }>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const idDistribucion = Number(req.params.idDistribucion);
      const { idCentroSalud, idUsuarioRecibe, temperaturaArriboC } = req.body;

      if (!idDistribucion || !idCentroSalud || !idUsuarioRecibe) {
        res.status(400).json({
          ok: false,
          mensaje: 'Orden de distribución, Centro de Salud y usuario receptor son obligatorios.'
        });
        return;
      }

      await this.centerRequestModel.confirmarRecepcionDespachoEnCentro({
        idDistribucion,
        idCentroSalud,
        idUsuarioRecibe,
        temperaturaArriboC
      });

      res.status(200).json({
        ok: true,
        mensaje: 'Recepción física confirmada; lotes incorporados al refrigerador del Centro de Salud.'
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'Error al confirmar la recepción del despacho subregional.',
        errores: [(error as Error).message]
      });
    }
  }
}
