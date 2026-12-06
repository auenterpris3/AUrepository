// server/models/UserModel.ts

import { Pool, RowDataPacket, ResultSetHeader } from 'mysql2/promise';

export interface IUserRow extends RowDataPacket {
  id_usuario: number;
  username: string;
  password_hash: string;
  id_personal: number;
  id_rol: number;
  codigo_rol: string;
  activo: boolean;
  ultimo_acceso: Date | null;
  cedula_personal: string;
  primer_nombre: string;
  primer_apellido: string;
  ambito_adscripcion: 'NACIONAL_MPPS' | 'SUBREGION' | 'CENTRO_SALUD';
  id_subregion: number | null;
  id_centro_salud: number | null;
}

export interface IRegisterUserPayload {
  username: string;
  passwordHash: string;
  idPersonal: number;
  idRol: number;
}

export interface IAdscribirPersonalPayload {
  cedula: string;
  primerNombre: string;
  segundoNombre?: string | undefined;
  primerApellido: string;
  segundoApellido?: string | undefined;
  sexo: 'Femenino' | 'Masculino';
  fechaNacimiento: string;
  profesion: string;
  cargo: string;
  correo: string;
  telefono: string;
  ambitoAdscripcion: 'NACIONAL_MPPS' | 'SUBREGION' | 'CENTRO_SALUD';
  idSubregion?: number | null | undefined;
  idCentroSalud?: number | null | undefined;
  username: string;
  passwordHash: string;
  codigoRol: string;
}

export interface IRegistrarAuditoriaPayload {
  codigoEvento: string;
  idUsuario: number | null;
  rolEnEvento: string;
  accionEjecutada: string;
  direccionIp: string;
  detalles?: string | undefined;
}

export class UserModel {
  private db: Pool;

  constructor(databasePool: Pool) {
    this.db = databasePool;
  }

  public async obtenerPorUsername(username: string): Promise<IUserRow | null> {
    const query = `
      SELECT 
        u.id_usuario, 
        u.username, 
        u.password_hash, 
        u.id_personal, 
        u.id_rol, 
        r.codigo_rol, 
        u.activo, 
        u.ultimo_acceso,
        p.cedula AS cedula_personal,
        p.primer_nombre,
        p.primer_apellido,
        p.ambito_adscripcion,
        p.id_subregion,
        p.id_centro_salud
      FROM usuarios u
      INNER JOIN roles r ON u.id_rol = r.id_rol
      INNER JOIN personal_salud p ON u.id_personal = p.id_personal
      WHERE u.username = ? AND u.activo = TRUE AND p.estatus = 'ACTIVO'
    `;

    const [rows] = await this.db.execute<IUserRow[]>(query, [username]);
    return rows[0] ?? null;
  }

  public async registrarUsuario(payload: IRegisterUserPayload): Promise<number> {
    const { username, passwordHash, idPersonal, idRol } = payload;

    const query = `
      INSERT INTO usuarios (username, password_hash, id_personal, id_rol, activo)
      VALUES (?, ?, ?, ?, TRUE)
    `;

    const [result] = await this.db.execute<ResultSetHeader>(query, [
      username,
      passwordHash,
      idPersonal,
      idRol
    ]);

    return result.insertId;
  }

  public async actualizarUltimoAcceso(idUsuario: number): Promise<boolean> {
    const query = `
      UPDATE usuarios 
      SET ultimo_acceso = CURRENT_TIMESTAMP 
      WHERE id_usuario = ?
    `;

    const [result] = await this.db.execute<ResultSetHeader>(query, [idUsuario]);
    return result.affectedRows > 0;
  }

  public async adscribirPersonalYUsuario(
    payload: IAdscribirPersonalPayload
  ): Promise<{ idPersonal: number; idUsuario: number }> {
    const connection = await this.db.getConnection();

    try {
      await connection.beginTransaction();

      const [rolRows] = await connection.execute<RowDataPacket[]>(
        `SELECT id_rol FROM roles WHERE codigo_rol = ?`,
        [payload.codigoRol]
      );
      const rolRow = rolRows[0];
      if (!rolRow) {
        throw new Error(`El rol '${payload.codigoRol}' no existe en el catálogo RBAC.`);
      }

      const [personalResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO personal_salud
         (cedula, primer_nombre, segundo_nombre, primer_apellido, segundo_apellido,
          sexo, fecha_nacimiento, profesion, cargo, correo, telefono,
          ambito_adscripcion, id_subregion, id_centro_salud, estatus)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVO')`,
        [
          payload.cedula,
          payload.primerNombre,
          payload.segundoNombre ?? null,
          payload.primerApellido,
          payload.segundoApellido ?? null,
          payload.sexo,
          payload.fechaNacimiento,
          payload.profesion,
          payload.cargo,
          payload.correo,
          payload.telefono,
          payload.ambitoAdscripcion,
          payload.idSubregion ?? null,
          payload.idCentroSalud ?? null
        ]
      );

      const idPersonal = personalResult.insertId;

      const [usuarioResult] = await connection.execute<ResultSetHeader>(
        `INSERT INTO usuarios (username, password_hash, id_personal, id_rol, activo)
         VALUES (?, ?, ?, ?, TRUE)`,
        [payload.username, payload.passwordHash, idPersonal, Number(rolRow.id_rol)]
      );

      await connection.commit();
      return { idPersonal, idUsuario: usuarioResult.insertId };
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  }

  public async listarPersonalPorSubregion(idSubregion: number): Promise<RowDataPacket[]> {
    const query = `
      SELECT 
        u.id_usuario,
        u.username,
        p.id_personal,
        p.cedula,
        p.primer_nombre,
        p.segundo_nombre,
        p.primer_apellido,
        p.segundo_apellido,
        p.correo,
        p.profesion,
        p.estatus,
        r.codigo_rol,
        cs.nombre AS centro_asignado
      FROM personal_salud p
      LEFT JOIN usuarios u ON u.id_personal = p.id_personal
      LEFT JOIN roles r ON r.id_rol = u.id_rol
      LEFT JOIN centros_salud cs ON cs.id_centro_salud = p.id_centro_salud
      WHERE p.id_subregion = ? OR cs.id_subregion = ?
      ORDER BY p.id_personal DESC
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query, [idSubregion, idSubregion]);
    return rows;
  }

  public async registrarEventoAuditoria(payload: IRegistrarAuditoriaPayload): Promise<number> {
    const query = `
      INSERT INTO auditoria_seguridad
      (codigo_evento, id_usuario, rol_en_evento, accion_ejecutada, direccion_ip, detalles)
      VALUES (?, ?, ?, ?, ?, ?)
    `;

    const [result] = await this.db.execute<ResultSetHeader>(query, [
      payload.codigoEvento,
      payload.idUsuario,
      payload.rolEnEvento,
      payload.accionEjecutada,
      payload.direccionIp,
      payload.detalles ?? null
    ]);

    return result.insertId;
  }

  public async listarAuditoriaForense(limite = 50): Promise<RowDataPacket[]> {
    const safeLimit = Math.max(1, Math.min(Number(limite) || 50, 200));
    const query = `
      SELECT 
        a.id_evento,
        a.codigo_evento,
        a.fecha_hora,
        u.username,
        a.rol_en_evento,
        a.accion_ejecutada,
        a.direccion_ip,
        a.detalles
      FROM auditoria_seguridad a
      LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario
      ORDER BY a.fecha_hora DESC
      LIMIT ${safeLimit}
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query);
    return rows;
  }

  public async obtenerMacroEstadisticasNacionales(): Promise<RowDataPacket> {
    const query = `
      SELECT
        (SELECT COUNT(*) FROM dosis_aplicadas) AS dosis_totales,
        (SELECT ROUND(COALESCE(AVG(cobertura_actual_pct), 0), 2) FROM estadisticas_demograficas) AS cobertura_nacional_pct,
        (SELECT COUNT(*) FROM estados_subregiones) AS subregiones_totales,
        (SELECT COUNT(*) FROM centros_salud WHERE estatus = 'ACTIVO') AS centros_salud_activos
    `;

    const [rows] = await this.db.execute<RowDataPacket[]>(query);
    return (
      rows[0] ?? ({
        dosis_totales: 0,
        cobertura_nacional_pct: 0,
        subregiones_totales: 0,
        centros_salud_activos: 0
      } as RowDataPacket)
    );
  }

  public async listarCatalogoVacunas(): Promise<RowDataPacket[]> {
    const [rows] = await this.db.execute<RowDataPacket[]>(
      `SELECT id_vacuna, codigo_vacuna, nombre, descripcion, total_dosis_recomendadas, grupo_etario_objetivo
       FROM vacunas
       ORDER BY codigo_vacuna ASC`
    );
    return rows;
  }
}
