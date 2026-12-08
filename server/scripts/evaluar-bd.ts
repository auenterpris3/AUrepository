// server/scripts/evaluar-bd.ts
// Script automatizado para evaluar si la base de datos au_corporation_db
// está correctamente enlazada y lista para cargar datos operativos.

import { RowDataPacket } from 'mysql2/promise';
import { databasePool } from '../config/database.js';
import { verificarPuenteBaseDatos } from '../middlewares/databaseConnectionMiddleware.js';

interface ICountRow extends RowDataPacket {
  total: number;
}

interface ICheckResult {
  paso: string;
  estado: 'OK' | 'ALERTA' | 'FALLO';
  detalle: string;
}

async function contarRegistros(tabla: string): Promise<number> {
  const [rows] = await databasePool.execute<ICountRow[]>(`SELECT COUNT(*) AS total FROM ${tabla}`);
  return Number(rows[0]?.total ?? 0);
}

async function ejecutarEvaluacion(): Promise<void> {
  const resultados: ICheckResult[] = [];
  const dbName = process.env.DB_NAME ?? 'au_corporation_db';

  console.log('\n=== EVALUACIÓN DE ENLACE Y PREPARACIÓN DE BASE DE DATOS (AU CORPORATION) ===\n');

  // 1. Verificación del puente de conexión
  const salud = await verificarPuenteBaseDatos(databasePool, true);
  if (!salud.conectado) {
    resultados.push({
      paso: '1. Enlace Proyecto <-> MySQL',
      estado: 'FALLO',
      detalle: `Sin conexión a '${dbName}': ${salud.error ?? 'Error desconocido'}`
    });
    imprimirResumen(resultados);
    await databasePool.end();
    process.exit(1);
  }

  resultados.push({
    paso: '1. Enlace Proyecto <-> MySQL',
    estado: 'OK',
    detalle: `Conectado a '${salud.baseDatos}' (latencia: ${salud.latenciaMs} ms)`
  });

  // 2. Verificación de tablas base (25 esperadas)
  const tablas = salud.tablasDetectadas ?? 0;
  resultados.push({
    paso: '2. Tablas del Esquema 3FN',
    estado: tablas >= 25 ? 'OK' : 'FALLO',
    detalle: `${tablas}/25 tablas base detectadas`
  });

  // 3. Verificación de vistas (2) y triggers (5)
  const [vistasRows] = await databasePool.execute<ICountRow[]>(
    `SELECT COUNT(*) AS total FROM information_schema.views WHERE table_schema = ?`,
    [dbName]
  );
  const [triggersRows] = await databasePool.execute<ICountRow[]>(
    `SELECT COUNT(*) AS total FROM information_schema.triggers WHERE trigger_schema = ?`,
    [dbName]
  );
  const totalVistas = Number(vistasRows[0]?.total ?? 0);
  const totalTriggers = Number(triggersRows[0]?.total ?? 0);

  resultados.push({
    paso: '3. Vistas Analíticas y Triggers',
    estado: totalVistas >= 2 && totalTriggers >= 5 ? 'OK' : 'ALERTA',
    detalle: `${totalVistas}/2 vistas analíticas, ${totalTriggers}/5 triggers activos`
  });

  // 4. Verificación de catálogos y semillas (roles, vacunas, geografía, master)
  const [roles, vacunas, estados, municipios, parroquias, masters] = await Promise.all([
    contarRegistros('roles'),
    contarRegistros('vacunas'),
    contarRegistros('estados_subregiones'),
    contarRegistros('municipios'),
    contarRegistros('parroquias'),
    databasePool
      .execute<ICountRow[]>(
        `SELECT COUNT(*) AS total
         FROM usuarios u
         INNER JOIN roles r ON r.id_rol = u.id_rol
         WHERE r.codigo_rol = 'MASTER' AND u.activo = TRUE`
      )
      .then(([r]) => Number(r[0]?.total ?? 0))
  ]);

  resultados.push({
    paso: '4. Catálogos PAI y Roles RBAC',
    estado: roles >= 6 && vacunas >= 9 ? 'OK' : 'ALERTA',
    detalle: `roles=${roles} (min 6), vacunas=${vacunas} (min 9)`
  });

  resultados.push({
    paso: '5. Semillas Geográficas',
    estado: estados >= 24 && municipios >= 24 && parroquias >= 24 ? 'OK' : 'ALERTA',
    detalle: `estados=${estados}, municipios=${municipios}, parroquias=${parroquias}`
  });

  resultados.push({
    paso: '6. Cuenta Única MASTER',
    estado: masters === 1 ? 'OK' : 'ALERTA',
    detalle:
      masters === 1
        ? '1 cuenta MASTER activa configurada en BD'
        : `Se detectaron ${masters} cuentas MASTER activas (recomendado: exactamente 1)`
  });

  // 5. Prueba transaccional de escritura/lectura con ROLLBACK seguro
  const conn = await databasePool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT INTO auditoria_seguridad (codigo_evento, id_usuario, rol_en_evento, accion_ejecutada, direccion_ip)
       VALUES (?, NULL, 'SISTEMA', 'Prueba transaccional de escritura/lectura AU', '127.0.0.1')`,
      [`TEST-EVAL-${Date.now().toString().slice(-6)}`]
    );
    await conn.rollback();

    resultados.push({
      paso: '7. Prueba Transaccional (INSERT + ROLLBACK)',
      estado: 'OK',
      detalle: 'Permisos de escritura y reversión ACID verificados sin alterar datos'
    });
  } catch (error) {
    await conn.rollback();
    resultados.push({
      paso: '7. Prueba Transaccional (INSERT + ROLLBACK)',
      estado: 'FALLO',
      detalle: `Error al probar escritura: ${(error as Error).message}`
    });
  } finally {
    conn.release();
  }

  const tieneFallos = imprimirResumen(resultados);
  await databasePool.end();
  process.exit(tieneFallos ? 1 : 0);
}

function imprimirResumen(resultados: ICheckResult[]): boolean {
  for (const r of resultados) {
    console.log(`[${r.estado.padEnd(6)}] ${r.paso}: ${r.detalle}`);
  }

  const fallos = resultados.filter(r => r.estado === 'FALLO').length;
  const alertas = resultados.filter(r => r.estado === 'ALERTA').length;

  console.log('\n---------------------------------------------------------------------------');
  if (fallos === 0 && alertas === 0) {
    console.log('DICTAMEN FINAL: BASE DE DATOS ENLAZADA Y 100% LISTA PARA CARGAR DATOS.');
  } else if (fallos === 0) {
    console.log(
      `DICTAMEN FINAL: BASE DE DATOS ENLAZADA CON ${alertas} ALERTA(S). Ejecute las semillas faltantes antes de producción.`
    );
  } else {
    console.log(
      `DICTAMEN FINAL: NO LISTA (${fallos} fallo(s) crítico(s)). Corrija los errores antes de cargar datos.`
    );
  }
  console.log('---------------------------------------------------------------------------\n');

  return fallos > 0;
}

ejecutarEvaluacion().catch(async error => {
  console.error('Error inesperado durante la evaluación de la base de datos:', error);
  await databasePool.end();
  process.exit(1);
});
