// server/models/PatientRecordModel.ts

import { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export interface IRegistrarPacientePayload {
  cedula: string;
  primerNombre: string;
  segundoNombre?: string | undefined;
  primerApellido: string;
  segundoApellido?: string | undefined;
  sexo: 'Femenino' | 'Masculino';
  fechaNacimiento: string;
  grupoSanguineo: 'O+' | 'O-' | 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-';
  direccion: string;
  idParroquia: number | null;
  correo?: string | undefined;
  telefono?: string | undefined;
  nombreRepresentante?: string | undefined;
}

export interface IRegistrarDosisPayload {
  idPaciente: number;
  idVacuna: number;
  idLote: number;
  idCentroSalud: number;
  idPersonalVacunador: number;
  idUsuarioResponsable: number;
  numeroDosis: number;
  fechaAplicacion: string;
  observaciones?: string | undefined;
}

export interface IExamenCertificadoItem {
  tipoExamen:
    | 'HEMATOLOGIA_GLICEMIA'
    | 'COPROPARASITOLOGICO_UROLOGICO'
    | 'VDRL_VIH'
    | 'EXUDADO_FARINGEO_PIEL'
    | 'CITOLOGIA_VAGINAL'
    | 'INMUNIZACION_PREVIA';
  resultado: string;
  archivoAdjuntoUrl: string;
  fechaExamen: string;
}

export interface IEmitirCertificadoPayload {
  codigoCertificado: string;
  idPaciente: number;
  idMedicoExaminador: number;
  idCentroSalud: number;
  ocupacionPuesto: string;
  fechaEmision: string;
  fechaVencimiento: string;
  observaciones?: string | undefined;
  examenes?: IExamenCertificadoItem[] | undefined;
}

export class PatientRecordModel {
  private db: Pool;

  constructor(databasePool: Pool) {
    this.db = databasePool;
  }

  public async registrarPaciente(payload: IRegistrarPacientePayload): Promise<number> {
    const query = `
      INSERT INTO pacientes
      (cedula, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido,
       sexo, fecha_nacimiento, grupo_sanguineo, direccion, id_parroquia,
       correo, telefono, nombre_representante)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [result] = await this.db.execute<ResultSetHeader>(query, [
      payload.cedula,
      payload.primerNombre,
      payload.segundoNombre ?? null,
      payload.primerApellido,
      payload.segundoApellido ?? null,
      payload.sexo,
      payload.fechaNacimiento,
      payload.grupoSanguineo,
      payload.direccion,
      payload.idParroquia,
      payload.correo ?? null,
      payload.telefono ?? null,
      payload.nombreRepresentante ?? null
    ]);

    return result.insertId;
  }

  public async consultarFichaYEsquemaPorCedula(
    cedula: string
  ): Promise<{ paciente: RowDataPacket; dosis: RowDataPacket[] } | null> {
    const [pacientes] = await this.db.execute<RowDataPacket[]>(
      `SELECT p.*, pa.nombre AS parroquia
       FROM pacientes p
       LEFT JOIN parroquias pa ON pa.id_parroquia = p.id_parroquia
       WHERE p.cedula = ?`,
      [cedula]
    );

    const paciente = pacientes[0];
    if (!paciente) {
      return null;
    }

    const [dosis] = await this.db.execute<RowDataPacket[]>(
      `SELECT
         da.id_dosis_aplicada,
         v.codigo_vacuna,
         v.nombre AS vacuna,
         da.numero_dosis,
         da.fecha_aplicacion,
         l.codigo_lote,
         cs.nombre AS centro_salud
       FROM dosis_aplicadas da
       INNER JOIN vacunas v ON v.id_vacuna = da.id_vacuna
       INNER JOIN lotes_vacunas l ON l.id_lote = da.id_lote
       INNER JOIN centros_salud cs ON cs.id_centro_salud = da.id_centro_salud
       WHERE da.id_paciente = ?
       ORDER BY da.fecha_aplicacion ASC`,
      [Number(paciente.id_paciente)]
    );

    return { paciente, dosis };
  }

  /**
   * Registra una dosis aplicada a un paciente, descontando simultáneamente 1 unidad
   * del lote real en inventario_centro_salud y auditando APLICACION_DOSIS en el Kardex.
   */
  public async registrarDosisAplicada(payload: IRegistrarDosisPayload): Promise<number> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [stockRows] = await connection.execute<RowDataPacket[]>(
        `SELECT cantidad_disponible
         FROM inventario_centro_salud
         WHERE id_centro_salud = ? AND id_lote = ?
         FOR UPDATE`,
        [payload.idCentroSalud, payload.idLote]
      );

      const stockLocal = stockRows[0];
      if (!stockLocal || Number(stockLocal.cantidad_disponible) < 1) {
        throw new Error('Stock local agotado para este lote en el Centro de Salud.');
      }

      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO dosis_aplicadas 
         (id_paciente, id_vacuna, id_lote, id_centro_salud, id_personal_vacunador, 
          numero_dosis, fecha_aplicacion, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          payload.idPaciente,
          payload.idVacuna,
          payload.idLote,
          payload.idCentroSalud,
          payload.idPersonalVacunador,
          payload.numeroDosis,
          payload.fechaAplicacion,
          payload.observaciones ?? null
        ]
      );

      await connection.execute(
        `UPDATE inventario_centro_salud
         SET cantidad_disponible = cantidad_disponible - 1
         WHERE id_centro_salud = ? AND id_lote = ?`,
        [payload.idCentroSalud, payload.idLote]
      );

      await connection.execute(
        `INSERT INTO movimientos_inventario
         (tipo_movimiento, id_lote, id_centro_salud, cantidad, id_usuario_responsable, observaciones)
         VALUES ('APLICACION_DOSIS', ?, ?, -1, ?, ?)`,
        [
          payload.idLote,
          payload.idCentroSalud,
          payload.idUsuarioResponsable,
          `Aplicación dosis #${payload.numeroDosis} a paciente ID ${payload.idPaciente}`
        ]
      );

      await connection.commit();
      return result.insertId;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  public async emitirCertificadoSalud(payload: IEmitirCertificadoPayload): Promise<number> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [result] = await connection.execute<ResultSetHeader>(
        `INSERT INTO certificados_salud 
         (codigo_certificado, id_paciente, id_medico_examinador, id_centro_salud, 
          ocupacion_puesto, fecha_emision, fecha_vencimiento, dictamen_aptitud, observaciones)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'APTO', ?)`,
        [
          payload.codigoCertificado,
          payload.idPaciente,
          payload.idMedicoExaminador,
          payload.idCentroSalud,
          payload.ocupacionPuesto,
          payload.fechaEmision,
          payload.fechaVencimiento,
          payload.observaciones ?? null
        ]
      );

      const idCertificado = result.insertId;

      if (payload.examenes && payload.examenes.length > 0) {
        for (const examen of payload.examenes) {
          await connection.execute(
            `INSERT INTO examenes_certificado
             (id_certificado, tipo_examen, resultado, archivo_adjunto_url, fecha_examen)
             VALUES (?, ?, ?, ?, ?)`,
            [
              idCertificado,
              examen.tipoExamen,
              examen.resultado,
              examen.archivoAdjuntoUrl,
              examen.fechaExamen
            ]
          );
        }
      }

      await connection.commit();
      return idCertificado;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }
}
