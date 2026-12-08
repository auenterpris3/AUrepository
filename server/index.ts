// server/index.ts

import http from 'node:http';
import { URL } from 'node:url';
import { databasePool } from './config/database.js';

// Modelos
import { UserModel } from './models/UserModel.js';
import { MppsRequestModel } from './models/MppsRequestModel.js';
import { SubregionInventoryModel } from './models/SubregionInventoryModel.js';
import { CenterRequestModel } from './models/CenterRequestModel.js';
import { DistributionModel } from './models/DistributionModel.js';
import { PatientRecordModel } from './models/PatientRecordModel.js';
import { GeographyModel } from './models/GeographyModel.js';
import { databaseHealthCheckHandler } from './middlewares/databaseConnectionMiddleware.js';

// Controladores
import { AuthController } from './controllers/AuthController.js';
import { MasterGovernanceController } from './controllers/MasterGovernanceController.js';
import { MppsRequestController } from './controllers/MppsRequestController.js';
import { SubregionInventoryController } from './controllers/SubregionInventoryController.js';
import { DistributionAnalyticsController } from './controllers/DistributionAnalyticsController.js';
import { HealthCenterController } from './controllers/HealthCenterController.js';

import { IApiResponse, IHttpRequest, IHttpResponse } from './types/http.js';

// Instanciación con Inyección de Dependencias
const userModel = new UserModel(databasePool);
const mppsRequestModel = new MppsRequestModel(databasePool);
const subregionInventoryModel = new SubregionInventoryModel(databasePool);
const centerRequestModel = new CenterRequestModel(databasePool);
const distributionModel = new DistributionModel(databasePool);
const patientRecordModel = new PatientRecordModel(databasePool);
const geographyModel = new GeographyModel(databasePool);

export const controllers = {
  auth: new AuthController(userModel),
  masterGovernance: new MasterGovernanceController(userModel, mppsRequestModel),
  mppsRequest: new MppsRequestController(mppsRequestModel, userModel),
  subregionInventory: new SubregionInventoryController(subregionInventoryModel, userModel),
  distributionAnalytics: new DistributionAnalyticsController(
    centerRequestModel,
    distributionModel,
    subregionInventoryModel,
    userModel
  ),
  healthCenter: new HealthCenterController(patientRecordModel, centerRequestModel, userModel)
};

function crearAdaptadorRespuesta(res: http.ServerResponse): IHttpResponse {
  let statusCode = 200;
  return {
    status(code: number): IHttpResponse {
      statusCode = code;
      return this;
    },
    json<TData = unknown>(payload: IApiResponse<TData>): void {
      res.writeHead(statusCode, {
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Allow-Origin': '*'
      });
      res.end(JSON.stringify(payload));
    }
  };
}

async function leerJsonBody(req: http.IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string));
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw) as Record<string, unknown>;
}

/**
 * Enrutador HTTP nativo ligero para exponer todos los controladores de AU Corporation.
 */
export const server = http.createServer(async (req, res) => {
  const httpRes = crearAdaptadorRespuesta(res);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    });
    res.end();
    return;
  }

  try {
    const parsedUrl = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = parsedUrl.pathname;
    const method = req.method ?? 'GET';
    const body = method === 'GET' ? {} : await leerJsonBody(req);
    const query = Object.fromEntries(parsedUrl.searchParams.entries());
    const clientIp = req.socket.remoteAddress ?? '127.0.0.1';

    const buildReq = <TBody = Record<string, unknown>, TParams = Record<string, string>>(
      params: TParams
    ): IHttpRequest<TBody, TParams> => ({
      body: body as TBody,
      params,
      query,
      ip: clientIp,
      headers: req.headers
    });

    // 0. Diagnóstico de Base de Datos y Catálogo Geográfico (Semillas)
    if (method === 'GET' && pathname === '/api/health/db') {
      await databaseHealthCheckHandler(buildReq({}), httpRes, databasePool);
      return;
    }
    if (method === 'GET' && pathname === '/api/geografia/catalogo') {
      const catalogo = await geographyModel.obtenerCatalogoCompleto();
      httpRes.status(200).json({
        ok: true,
        mensaje: 'Catálogo geográfico territorial cargado desde au_corporation_db.',
        datos: catalogo
      });
      return;
    }

    // 1. Autenticación
    if (method === 'POST' && pathname === '/api/auth/login') {
      await controllers.auth.iniciarSesion(buildReq({}), httpRes);
      return;
    }
    if (method === 'POST' && pathname === '/api/auth/recuperar-clave') {
      await controllers.auth.solicitarRecuperacionClave(buildReq({}), httpRes);
      return;
    }

    // 2. Gobernanza Nacional / Ente Maestro (MPPS)
    if (method === 'GET' && pathname === '/api/master/dashboard') {
      await controllers.masterGovernance.obtenerDashboardNacional(buildReq({}), httpRes);
      return;
    }
    if (method === 'GET' && pathname === '/api/master/catalogos') {
      await controllers.masterGovernance.obtenerCatalogosMaestros(buildReq({}), httpRes);
      return;
    }
    if (method === 'GET' && pathname === '/api/master/solicitudes-mpps') {
      await controllers.masterGovernance.listarBandejaOficiosMpps(buildReq({}), httpRes);
      return;
    }
    const matchDictamenMpps = pathname.match(/^\/api\/master\/solicitudes-mpps\/(\d+)\/dictamen$/);
    if (method === 'PATCH' && matchDictamenMpps?.[1]) {
      await controllers.masterGovernance.dictaminarOficioSubregional(
        buildReq({ idSolicitud: matchDictamenMpps[1] }),
        httpRes
      );
      return;
    }

    // 3. Subregión: Solicitudes Escritas Formales al MPPS (Regla 1)
    if (method === 'POST' && pathname === '/api/subregion/solicitudes-mpps') {
      await controllers.mppsRequest.emitirOficioEscritoMpps(buildReq({}), httpRes);
      return;
    }
    const matchOficiosSub = pathname.match(/^\/api\/subregion\/(\d+)\/solicitudes-mpps$/);
    if (method === 'GET' && matchOficiosSub?.[1]) {
      await controllers.mppsRequest.listarOficiosPorSubregion(
        buildReq({ idSubregion: matchOficiosSub[1] }),
        httpRes
      );
      return;
    }

    // 4. Subregión: Control y Auditoría de Inventario + Personal (Regla 2)
    const matchInvSub = pathname.match(/^\/api\/subregion\/(\d+)\/inventario$/);
    if (method === 'GET' && matchInvSub?.[1]) {
      await controllers.subregionInventory.obtenerPanelInventarioSubregional(
        buildReq({ idSubregion: matchInvSub[1] }),
        httpRes
      );
      return;
    }
    if (method === 'POST' && pathname === '/api/subregion/inventario/ingreso-mpps') {
      await controllers.subregionInventory.registrarRecepcionLoteMpps(buildReq({}), httpRes);
      return;
    }
    if (method === 'PATCH' && pathname === '/api/subregion/inventario/auditoria') {
      await controllers.subregionInventory.auditarYActualizarExistencias(buildReq({}), httpRes);
      return;
    }
    const matchPersonalSub = pathname.match(/^\/api\/subregion\/(\d+)\/personal$/);
    if (method === 'GET' && matchPersonalSub?.[1]) {
      await controllers.subregionInventory.listarPersonalSubregion(
        buildReq({ idSubregion: matchPersonalSub[1] }),
        httpRes
      );
      return;
    }
    if (method === 'POST' && pathname === '/api/subregion/personal') {
      await controllers.subregionInventory.adscribirPersonalSanitario(buildReq({}), httpRes);
      return;
    }

    // 5. Subregión: Logística de Distribución Asistida por Demanda (Regla 3)
    const matchMatrizDist = pathname.match(/^\/api\/subregion\/(\d+)\/distribucion\/matriz$/);
    if (method === 'GET' && matchMatrizDist?.[1]) {
      await controllers.distributionAnalytics.calcularMatrizDistribucionPorDemanda(
        buildReq({ idSubregion: matchMatrizDist[1] }),
        httpRes
      );
      return;
    }
    if (method === 'POST' && pathname === '/api/subregion/peticiones/evaluar-factibilidad') {
      await controllers.distributionAnalytics.evaluarFactibilidadPeticionMicro(
        buildReq({}),
        httpRes
      );
      return;
    }
    if (method === 'POST' && pathname === '/api/subregion/distribucion/despachar') {
      await controllers.distributionAnalytics.ejecutarOrdenDespacho(buildReq({}), httpRes);
      return;
    }

    // 6. Centro de Salud y Portal Ciudadano
    if (method === 'POST' && pathname === '/api/centro-salud/pacientes') {
      await controllers.healthCenter.registrarPaciente(buildReq({}), httpRes);
      return;
    }
    const matchTarjeta = pathname.match(/^\/api\/ciudadano\/tarjeta\/([^/]+)$/);
    if (method === 'GET' && matchTarjeta?.[1]) {
      await controllers.healthCenter.consultarEsquemaVacunacion(
        buildReq({ cedula: decodeURIComponent(matchTarjeta[1]) }),
        httpRes
      );
      return;
    }
    if (method === 'POST' && pathname === '/api/centro-salud/dosis') {
      await controllers.healthCenter.aplicarDosisVacuna(buildReq({}), httpRes);
      return;
    }
    if (method === 'POST' && pathname === '/api/centro-salud/certificados') {
      await controllers.healthCenter.emitirCertificadoSalud(buildReq({}), httpRes);
      return;
    }
    const matchInvCentro = pathname.match(/^\/api\/centro-salud\/(\d+)\/inventario$/);
    if (method === 'GET' && matchInvCentro?.[1]) {
      await controllers.healthCenter.obtenerInventarioLocal(
        buildReq({ idCentroSalud: matchInvCentro[1] }),
        httpRes
      );
      return;
    }
    if (method === 'POST' && pathname === '/api/centro-salud/peticiones') {
      await controllers.healthCenter.emitirPeticionDigitalMicro(buildReq({}), httpRes);
      return;
    }
    const matchRecibirDist = pathname.match(/^\/api\/centro-salud\/distribuciones\/(\d+)\/recibir$/);
    if (method === 'POST' && matchRecibirDist?.[1]) {
      await controllers.healthCenter.confirmarRecepcionDespachoSubregional(
        buildReq({ idDistribucion: matchRecibirDist[1] }),
        httpRes
      );
      return;
    }

    httpRes.status(404).json({
      ok: false,
      mensaje: `Ruta no encontrada: ${method} ${pathname}`
    });
  } catch (error) {
    httpRes.status(500).json({
      ok: false,
      mensaje: 'Error inesperado en el servidor AU Corporation.',
      errores: [(error as Error).message]
    });
  }
});

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  server.listen(port, () => {
    console.log(`[AU Corporation API] Servidor activo en http://localhost:${port}`);
  });
}
