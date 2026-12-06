// server/controllers/DistributionAnalyticsController.ts

import { CenterRequestModel, IAnalisisDemograficoPayload } from '../models/CenterRequestModel.js';
import { DistributionModel, IEjecutarDespachoPayload } from '../models/DistributionModel.js';
import { SubregionInventoryModel } from '../models/SubregionInventoryModel.js';
import { UserModel } from '../models/UserModel.js';
import { IHttpRequest, IHttpResponse } from '../types/http.js';

export type CriterioEquidadTerritorial = 'BALANCEADO' | 'TASA_OBJETIVO' | 'ALTA_DENSIDAD';

export interface IAsignacionOptimaCentro {
  idCentroSalud: number;
  centroSalud: string;
  parroquia: string;
  poblacionTotal: number;
  densidadHabKm2: number;
  tasaPoblacionObjetivoPct: number;
  brechaDemografica: number;
  stockDisponibleCentro: number;
  capacidadCadenaFrio: number;
  indicePrioridad: number;
  cuotaOptimaSugerida: number;
}

export class DistributionAnalyticsController {
  private centerRequestModel: CenterRequestModel;
  private distributionModel: DistributionModel;
  private inventoryModel: SubregionInventoryModel;
  private userModel: UserModel;

  constructor(
    centerRequestModel: CenterRequestModel,
    distributionModel: DistributionModel,
    inventoryModel: SubregionInventoryModel,
    userModel: UserModel
  ) {
    this.centerRequestModel = centerRequestModel;
    this.distributionModel = distributionModel;
    this.inventoryModel = inventoryModel;
    this.userModel = userModel;
  }

  /**
   * Vista asociada: client/src/pages/subregion/distribution-analytics.html
   * Regla de Negocio 3 (Logística de Distribución Asistida por Demanda):
   * Procesa la densidad demográfica (hab/km²) y la tasa de población objetivo (%)
   * de la parroquia de cada Centro de Salud subordinado para calcular cuotas eficientes y equitativas.
   */
  public async calcularMatrizDistribucionPorDemanda(
    req: IHttpRequest<
      Record<string, never>,
      { idSubregion: string },
      { idVacuna?: string; criterio?: string; superficieDefaultKm2?: string }
    >,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const idSubregion = Number(req.params.idSubregion);
      const idVacuna = Number(req.query.idVacuna ?? 1);
      const criterio =
        (req.query.criterio as CriterioEquidadTerritorial | undefined) ?? 'BALANCEADO';
      const superficieRefKm2 = Math.max(Number(req.query.superficieDefaultKm2 ?? 65), 1);

      if (!idSubregion) {
        res.status(400).json({ ok: false, mensaje: 'Identificador de Subregión inválido.' });
        return;
      }

      const [territorios, stockSubregionRow, distribucionesEmitidas] = await Promise.all([
        this.centerRequestModel.obtenerAnalisisTerritorialPorSubregion(idSubregion),
        this.inventoryModel.obtenerStockPorSubregionYVacuna(idSubregion, idVacuna),
        this.distributionModel.listarDistribucionesPorSubregion(idSubregion)
      ]);

      const stockSubregionalDisponible = Number(stockSubregionRow?.total_disponible ?? 0);

      let pesoTasa = 0.6;
      let pesoDensidad = 0.4;
      if (criterio === 'TASA_OBJETIVO') {
        pesoTasa = 0.8;
        pesoDensidad = 0.2;
      } else if (criterio === 'ALTA_DENSIDAD') {
        pesoTasa = 0.35;
        pesoDensidad = 0.65;
      }

      const preCalculo = territorios.map(row => {
        const poblacionTotal = Math.max(Number(row.poblacion_total ?? 1), 1);
        const poblacionObjetivo = Number(row.poblacion_objetivo_vacunacion ?? 0);
        const stockCentro = Number(row.stock_disponible_centro ?? 0);
        const capacidadFrio = Number(row.capacidad_cadena_frio ?? 500);
        const brechaBruta = Number(row.brecha_demografica_estimada ?? 0);

        // Variables territoriales exigidas por la Regla 3:
        const densidadHabKm2 = Math.round(poblacionTotal / superficieRefKm2);
        const tasaPoblacionObjetivoPct = Number(
          ((poblacionObjetivo / poblacionTotal) * 100).toFixed(2)
        );

        const cupoRefrigeracionLibre = Math.max(capacidadFrio - stockCentro, 0);
        const demandaFactible = Math.min(Math.max(brechaBruta - stockCentro, 0), cupoRefrigeracionLibre);

        return {
          idCentroSalud: Number(row.id_centro_salud),
          centroSalud: String(row.centro_salud),
          parroquia: String(row.parroquia),
          poblacionTotal,
          densidadHabKm2,
          tasaPoblacionObjetivoPct,
          brechaDemografica: demandaFactible,
          stockDisponibleCentro: stockCentro,
          capacidadCadenaFrio: capacidadFrio
        };
      });

      const maxDensidad = Math.max(...preCalculo.map(c => c.densidadHabKm2), 1);
      const maxTasa = Math.max(...preCalculo.map(c => c.tasaPoblacionObjetivoPct), 1);

      const ponderados = preCalculo.map(c => {
        const normDens = c.densidadHabKm2 / maxDensidad;
        const normTasa = c.tasaPoblacionObjetivoPct / maxTasa;
        // Piso rural mínimo (0.25) para garantizar equidad territorial hacia zonas dispersas
        const indicePrioridad = Math.round(
          (normTasa * pesoTasa + Math.max(normDens, 0.25) * pesoDensidad) * 100
        );
        const pesoAsignacion = c.brechaDemografica * (indicePrioridad / 100);

        return { ...c, indicePrioridad, pesoAsignacion };
      });

      const demandaTotalTerritorial = ponderados.reduce((acc, c) => acc + c.brechaDemografica, 0);
      const sumaPesos = ponderados.reduce((acc, c) => acc + c.pesoAsignacion, 0);

      const requiereReabastecimientoMacro = stockSubregionalDisponible < demandaTotalTerritorial;
      const deficitParaOficioMpps = Math.max(
        demandaTotalTerritorial - stockSubregionalDisponible,
        0
      );

      const matrizAsignacion: IAsignacionOptimaCentro[] = ponderados
        .map(c => {
          let cuotaOptimaSugerida = 0;
          if (c.brechaDemografica > 0 && stockSubregionalDisponible > 0) {
            if (!requiereReabastecimientoMacro) {
              cuotaOptimaSugerida = c.brechaDemografica;
            } else if (sumaPesos > 0) {
              cuotaOptimaSugerida = Math.floor(
                (c.pesoAsignacion / sumaPesos) * stockSubregionalDisponible
              );
            }
          }

          const { pesoAsignacion: _omit, ...limpio } = c;
          return { ...limpio, cuotaOptimaSugerida };
        })
        .sort((a, b) => b.indicePrioridad - a.indicePrioridad);

      res.status(200).json({
        ok: true,
        mensaje: 'Matriz analítica de distribución territorial calculada.',
        datos: {
          criterioAplicado: criterio,
          stockSubregionalDisponible,
          demandaTotalTerritorial,
          requiereReabastecimientoMacro,
          deficitParaOficioMpps,
          matrizAsignacion,
          distribucionesEmitidas
        }
      });
    } catch (error) {
      res.status(500).json({
        ok: false,
        mensaje: 'Error en el motor analítico de distribución territorial.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Compuerta obligatoria ("si y solo si"):
   * Evalúa y registra la factibilidad demográfica previa antes de aprobar una petición Micro.
   */
  public async evaluarFactibilidadPeticionMicro(
    req: IHttpRequest<IAnalisisDemograficoPayload>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;
      if (!payload.idPeticion || !payload.idEstadistica || !payload.dictamenTecnico?.trim()) {
        res.status(400).json({
          ok: false,
          mensaje: 'La petición, estadística parroquial y el dictamen técnico son obligatorios.'
        });
        return;
      }

      const resultado = await this.centerRequestModel.registrarAnalisisDemografico(payload);

      res.status(201).json({
        ok: true,
        mensaje: resultado.esFactible
          ? resultado.requiereMacro
            ? 'Petición demográficamente factible, pero en espera de reabastecimiento Macro (MPPS).'
            : 'Análisis demográfico aprobado; petición habilitada para orden de despacho.'
          : 'Petición rechazada por no superar el umbral de factibilidad demográfica.',
        datos: resultado
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'Error al evaluar la factibilidad demográfica territorial.',
        errores: [(error as Error).message]
      });
    }
  }

  /**
   * Vista asociada: client/src/pages/subregion/distribution-analytics.html
   * Autoriza y ejecuta la orden de despacho hacia un Centro de Salud subordinado.
   */
  public async ejecutarOrdenDespacho(
    req: IHttpRequest<Omit<IEjecutarDespachoPayload, 'codigoDistribucion'>>,
    res: IHttpResponse
  ): Promise<void> {
    try {
      const payload = req.body;

      if (payload.cantidadDespachada <= 0) {
        res.status(400).json({
          ok: false,
          mensaje: 'La cantidad de dosis a despachar debe ser mayor a cero.'
        });
        return;
      }

      if (payload.temperaturaTransporteC < -25 || payload.temperaturaTransporteC > 8) {
        res.status(400).json({
          ok: false,
          mensaje:
            'Temperatura de traslado fuera del rango normativo PAI (-25 °C a +8.0 °C). Despacho bloqueado por seguridad biológica.'
        });
        return;
      }

      const codigoDistribucion = `DIST-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

      const idDistribucion = await this.distributionModel.ejecutarDespachoAprobado({
        ...payload,
        codigoDistribucion
      });

      await this.userModel.registrarEventoAuditoria({
        codigoEvento: `LOG-DIST-${Date.now().toString().slice(-5)}`,
        idUsuario: payload.idUsuarioDespacha,
        rolEnEvento: 'SUBREGION',
        accionEjecutada: `Emisión de orden ${codigoDistribucion} (${payload.cantidadDespachada} dosis) a Centro #${payload.idCentroSalud}`,
        direccionIp: req.ip ?? '127.0.0.1'
      });

      res.status(201).json({
        ok: true,
        mensaje: `Orden de distribución ${codigoDistribucion} emitida y puesta en tránsito.`,
        datos: { idDistribucion, codigoDistribucion }
      });
    } catch (error) {
      res.status(400).json({
        ok: false,
        mensaje: 'No fue posible ejecutar la orden de despacho subregional.',
        errores: [(error as Error).message]
      });
    }
  }
}
