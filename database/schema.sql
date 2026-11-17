-- ============================================================================
-- PROYECTO: AU Corporation
-- SISTEMA: Gestión de Inmunización, Certificación de Salud, Abastecimiento y Auditoría
-- SCRIPT: Definición del Esquema de Base de Datos (DDL), Reglas de Negocio y Datos Semilla
-- MOTOR RECOMENDADO: MySQL 8.0+ / MariaDB 10.5+ / PostgreSQL (con tipos equivalentes)
-- ============================================================================

CREATE DATABASE IF NOT EXISTS au_corporation_db
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE au_corporation_db;

-- ----------------------------------------------------------------------------
-- Deshabilitar chequeo de llaves foráneas temporalmente para recarga limpia
-- ----------------------------------------------------------------------------
SET FOREIGN_KEY_CHECKS = 0;

DROP VIEW IF EXISTS vw_analisis_territorial_distribucion;
DROP VIEW IF EXISTS vw_existencias_subregion;

DROP TRIGGER IF EXISTS trg_detalle_distribucion_validar_stock;
DROP TRIGGER IF EXISTS trg_distribucion_validar_factibilidad;
DROP TRIGGER IF EXISTS trg_peticion_validar_factibilidad_recepcion;
DROP TRIGGER IF EXISTS trg_analisis_validar_territorio;
DROP TRIGGER IF EXISTS trg_peticion_validar_jurisdiccion;

DROP TABLE IF EXISTS examenes_certificado;
DROP TABLE IF EXISTS certificados_salud;
DROP TABLE IF EXISTS movimientos_inventario;
DROP TABLE IF EXISTS detalle_distribucion_centro;
DROP TABLE IF EXISTS distribuciones_subregion_centro;
DROP TABLE IF EXISTS analisis_factibilidad_demografica;
DROP TABLE IF EXISTS detalle_peticion_centro;
DROP TABLE IF EXISTS peticiones_biologicos_centro;
DROP TABLE IF EXISTS detalle_solicitud_mpps;
DROP TABLE IF EXISTS solicitudes_reabastecimiento_mpps;
DROP TABLE IF EXISTS dosis_aplicadas;
DROP TABLE IF EXISTS inventario_centro_salud;
DROP TABLE IF EXISTS inventario_subregion;
DROP TABLE IF EXISTS lotes_vacunas;
DROP TABLE IF EXISTS vacunas;
DROP TABLE IF EXISTS pacientes;
DROP TABLE IF EXISTS auditoria_seguridad;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS personal_salud;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS centros_salud;
DROP TABLE IF EXISTS estadisticas_demograficas;
DROP TABLE IF EXISTS parroquias;
DROP TABLE IF EXISTS municipios;
DROP TABLE IF EXISTS estados_subregiones;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- MÓDULO 1: DIVISIÓN GEOGRÁFICA, SANITARIA Y DEMOGRAFÍA TERRITORIAL
-- ============================================================================

-- 1. Jurisdicciones sanitarias y Estados
CREATE TABLE estados_subregiones (
    id_subregion INT AUTO_INCREMENT PRIMARY KEY,
    codigo_subregion VARCHAR(30) NOT NULL UNIQUE COMMENT 'Ej: SUB-GUARICO-01, SUB-MIRANDA-02',
    nombre VARCHAR(100) NOT NULL COMMENT 'Nombre del estado o región sanitaria',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB COMMENT='Estados y jurisdicciones sanitarias subregionales';

-- 2. Municipios por Subregión
CREATE TABLE municipios (
    id_municipio INT AUTO_INCREMENT PRIMARY KEY,
    id_subregion INT NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    CONSTRAINT fk_municipio_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Municipios asociados a cada subregión de salud';

-- 3. Parroquias / Ciudades
CREATE TABLE parroquias (
    id_parroquia INT AUTO_INCREMENT PRIMARY KEY,
    id_municipio INT NOT NULL,
    nombre VARCHAR(100) NOT NULL,
    ciudad VARCHAR(100) NULL,
    CONSTRAINT fk_parroquia_municipio FOREIGN KEY (id_municipio)
        REFERENCES municipios (id_municipio) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Parroquias y ciudades de ubicación geográfica';

-- 4. Estadísticas Demográficas por Territorio (Soporte de Factibilidad Micro y Proyección Macro)
CREATE TABLE estadisticas_demograficas (
    id_estadistica INT AUTO_INCREMENT PRIMARY KEY,
    id_parroquia INT NOT NULL,
    anio_referencia YEAR NOT NULL COMMENT 'Año censal o período epidemiológico de referencia',
    poblacion_total INT NOT NULL,
    poblacion_infantil_0_5 INT NOT NULL DEFAULT 0 COMMENT 'Población objetivo 0 a 5 años',
    poblacion_escolar_6_14 INT NOT NULL DEFAULT 0 COMMENT 'Población objetivo 6 a 14 años',
    poblacion_adulta_15_59 INT NOT NULL DEFAULT 0 COMMENT 'Población objetivo 15 a 59 años',
    poblacion_mayor_60 INT NOT NULL DEFAULT 0 COMMENT 'Población objetivo 60 años o más',
    poblacion_gestante INT NOT NULL DEFAULT 0 COMMENT 'Mujeres gestantes estimadas',
    poblacion_objetivo_vacunacion INT NOT NULL COMMENT 'Población susceptible o meta anual de inmunización del territorio',
    cobertura_actual_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00 COMMENT 'Cobertura vacunal alcanzada en el territorio (0.00 - 100.00)',
    fuente_oficial VARCHAR(120) NULL COMMENT 'Ej: INE, Censo Epidemiológico MPPS',
    fecha_actualizacion DATE NOT NULL,
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_demografia_parroquia FOREIGN KEY (id_parroquia)
        REFERENCES parroquias (id_parroquia) ON DELETE CASCADE,
    CONSTRAINT uq_demografia_parroquia_anio UNIQUE (id_parroquia, anio_referencia),
    CONSTRAINT chk_demografia_poblacion CHECK (
        poblacion_total > 0
        AND poblacion_infantil_0_5 >= 0
        AND poblacion_escolar_6_14 >= 0
        AND poblacion_adulta_15_59 >= 0
        AND poblacion_mayor_60 >= 0
        AND poblacion_gestante >= 0
        AND poblacion_objetivo_vacunacion >= 0
        AND poblacion_objetivo_vacunacion <= poblacion_total
    ),
    CONSTRAINT chk_demografia_cobertura CHECK (
        cobertura_actual_pct >= 0.00 AND cobertura_actual_pct <= 100.00
    )
) ENGINE=InnoDB COMMENT='Indicadores demográficos territoriales para validar factibilidad de distribución biológica';

-- 5. Centros de Salud (Hospitales, CDI, Ambulatorios)
CREATE TABLE centros_salud (
    id_centro_salud INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL COMMENT 'Ej: CDI Che Guevara, Ambulatorio Central, Hospital Ranuarez',
    tipo_centro ENUM('CDI', 'AMBULATORIO', 'HOSPITAL', 'CLINICA_POPULAR') NOT NULL DEFAULT 'AMBULATORIO',
    direccion TEXT NOT NULL,
    telefono VARCHAR(25) NULL,
    id_subregion INT NOT NULL,
    id_parroquia INT NOT NULL COMMENT 'Territorio específico del centro para cruce demográfico obligatorio',
    capacidad_cadena_frio INT NULL COMMENT 'Capacidad máxima estimada en dosis bajo cadena de frío',
    estatus ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_centro_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_centro_parroquia FOREIGN KEY (id_parroquia)
        REFERENCES parroquias (id_parroquia) ON DELETE RESTRICT,
    CONSTRAINT chk_centro_capacidad CHECK (
        capacidad_cadena_frio IS NULL OR capacidad_cadena_frio >= 0
    )
) ENGINE=InnoDB COMMENT='Establecimientos de salud donde se aplican vacunas y emiten certificados';

-- ============================================================================
-- MÓDULO 2: ACCESOS, PERSONAL Y AUDITORÍA DE SEGURIDAD
-- ============================================================================

-- 6. Roles del Sistema (RBAC)
CREATE TABLE roles (
    id_rol INT AUTO_INCREMENT PRIMARY KEY,
    codigo_rol VARCHAR(30) NOT NULL UNIQUE COMMENT 'MASTER, SUBREGION, COORDINADOR_CS, OPERADOR_VAC, REGISTRADOR, MEDICO_EXAMINADOR',
    descripcion VARCHAR(150) NOT NULL
) ENGINE=InnoDB COMMENT='Catálogo de roles y permisos de acceso';

-- 7. Personal de Salud (Nivel Nacional MPPS, Subregional y Centros de Salud)
CREATE TABLE personal_salud (
    id_personal INT AUTO_INCREMENT PRIMARY KEY,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    primer_nombre VARCHAR(60) NOT NULL,
    segundo_nombre VARCHAR(60) NULL,
    primer_apellido VARCHAR(60) NOT NULL,
    segundo_apellido VARCHAR(60) NULL,
    sexo ENUM('Femenino', 'Masculino') NOT NULL,
    fecha_nacimiento DATE NOT NULL,
    profesion VARCHAR(100) NULL COMMENT 'Ej: Médico Cirujano, Epidemiólogo, Lic. en Enfermería',
    cargo VARCHAR(100) NULL COMMENT 'Ej: Vacunador, Coordinador Subregional, Coordinador CS, Registrador',
    correo VARCHAR(120) NOT NULL UNIQUE,
    telefono VARCHAR(30) NULL,
    ambito_adscripcion ENUM('NACIONAL_MPPS', 'SUBREGION', 'CENTRO_SALUD') NOT NULL DEFAULT 'CENTRO_SALUD'
        COMMENT 'Nivel jerárquico donde opera el trabajador',
    id_subregion INT NULL COMMENT 'Requerido cuando ambito_adscripcion = SUBREGION',
    id_centro_salud INT NULL COMMENT 'Requerido cuando ambito_adscripcion = CENTRO_SALUD',
    estatus ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_personal_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_personal_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT,
    CONSTRAINT chk_personal_ambito CHECK (
        (ambito_adscripcion = 'NACIONAL_MPPS' AND id_subregion IS NULL AND id_centro_salud IS NULL)
        OR (ambito_adscripcion = 'SUBREGION' AND id_subregion IS NOT NULL AND id_centro_salud IS NULL)
        OR (ambito_adscripcion = 'CENTRO_SALUD' AND id_centro_salud IS NOT NULL)
    )
) ENGINE=InnoDB COMMENT='Trabajadores de salud adscritos a nivel MPPS, Subregión o Centro de Salud';

-- 8. Cuentas de Acceso (Usuarios)
CREATE TABLE usuarios (
    id_usuario INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    id_personal INT NOT NULL UNIQUE,
    id_rol INT NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    ultimo_acceso TIMESTAMP NULL,
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_usuario_personal FOREIGN KEY (id_personal)
        REFERENCES personal_salud (id_personal) ON DELETE CASCADE,
    CONSTRAINT fk_usuario_rol FOREIGN KEY (id_rol)
        REFERENCES roles (id_rol) ON DELETE RESTRICT
) ENGINE=InnoDB COMMENT='Credenciales de autenticación para el personal';

-- 9. Bitácora de Auditoría de Seguridad (Security Log)
CREATE TABLE auditoria_seguridad (
    id_evento BIGINT AUTO_INCREMENT PRIMARY KEY,
    codigo_evento VARCHAR(30) NOT NULL UNIQUE COMMENT 'Ej: LOG-001, LOG-002',
    id_usuario INT NULL,
    rol_en_evento VARCHAR(30) NOT NULL,
    accion_ejecutada VARCHAR(255) NOT NULL,
    direccion_ip VARCHAR(45) NOT NULL,
    detalles TEXT NULL,
    fecha_hora TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_auditoria_usuario FOREIGN KEY (id_usuario)
        REFERENCES usuarios (id_usuario) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='Trazabilidad y auditoría de operaciones de seguridad';

-- ============================================================================
-- MÓDULO 3: PACIENTES / PERSONAS VACUNADAS
-- ============================================================================

-- 10. Ficha de Pacientes
CREATE TABLE pacientes (
    id_paciente INT AUTO_INCREMENT PRIMARY KEY,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    primer_nombre VARCHAR(60) NOT NULL,
    segundo_nombre VARCHAR(60) NULL,
    primer_apellido VARCHAR(60) NOT NULL,
    segundo_apellido VARCHAR(60) NULL,
    sexo ENUM('Femenino', 'Masculino') NOT NULL,
    fecha_nacimiento DATE NOT NULL,
    grupo_sanguineo ENUM('O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-') NOT NULL,
    direccion TEXT NOT NULL,
    id_parroquia INT NULL,
    correo VARCHAR(120) NULL,
    telefono VARCHAR(30) NULL,
    nombre_representante VARCHAR(150) NULL COMMENT 'Nombre del tutor o representante si es menor de edad',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_paciente_parroquia FOREIGN KEY (id_parroquia)
        REFERENCES parroquias (id_parroquia) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='Registro de personas y vacunados del sistema';

-- ============================================================================
-- MÓDULO 4: CATÁLOGO DE BIOLÓGICOS, INVENTARIOS Y DOSIS APLICADAS
-- ============================================================================

-- 11. Catálogo de Vacunas
CREATE TABLE vacunas (
    id_vacuna INT AUTO_INCREMENT PRIMARY KEY,
    codigo_vacuna VARCHAR(30) NOT NULL UNIQUE COMMENT 'Ej: BCG, POLIO, DTP, SRP, PENTA, TT, HEP-B, FA, HIB',
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT NULL,
    total_dosis_recomendadas INT NOT NULL DEFAULT 1,
    grupo_etario_objetivo ENUM(
        'INFANTIL_0_5',
        'ESCOLAR_6_14',
        'ADULTO_15_59',
        'ADULTO_MAYOR_60',
        'GESTANTE',
        'POBLACION_GENERAL'
    ) NOT NULL DEFAULT 'POBLACION_GENERAL' COMMENT 'Cohorte demográfica principal para cálculo de factibilidad',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_vacuna_dosis CHECK (total_dosis_recomendadas > 0)
) ENGINE=InnoDB COMMENT='Catálogo nacional de biológicos e inmunizaciones';

-- 12. Maestro de Lotes de Vacunas (Normalizado en 3FN: independiente de la ubicación física)
CREATE TABLE lotes_vacunas (
    id_lote INT AUTO_INCREMENT PRIMARY KEY,
    codigo_lote VARCHAR(50) NOT NULL UNIQUE,
    id_vacuna INT NOT NULL,
    fabricante VARCHAR(100) NULL,
    fecha_fabricacion DATE NULL,
    fecha_vencimiento DATE NOT NULL,
    temperatura_min_c DECIMAL(4,1) NOT NULL DEFAULT 2.0 COMMENT 'Límite inferior de cadena de frío (°C)',
    temperatura_max_c DECIMAL(4,1) NOT NULL DEFAULT 8.0 COMMENT 'Límite superior de cadena de frío (°C)',
    estatus_lote ENUM('ACTIVO', 'CUARENTENA', 'VENCIDO', 'AGOTADO') NOT NULL DEFAULT 'ACTIVO',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_lote_vacuna FOREIGN KEY (id_vacuna)
        REFERENCES vacunas (id_vacuna) ON DELETE RESTRICT,
    CONSTRAINT chk_lote_fechas CHECK (fecha_fabricacion IS NULL OR fecha_vencimiento > fecha_fabricacion),
    CONSTRAINT chk_lote_temp CHECK (temperatura_max_c >= temperatura_min_c)
) ENGINE=InnoDB COMMENT='Catálogo maestro de lotes biológicos para trazabilidad nacional, subregional y local';

-- 13. Inventario de Biológicos en Instalaciones de la Subregión (Nivel Micro - Almacén Subregional)
CREATE TABLE inventario_subregion (
    id_inventario_subregion INT AUTO_INCREMENT PRIMARY KEY,
    id_subregion INT NOT NULL,
    id_lote INT NOT NULL,
    ubicacion_almacen VARCHAR(120) NULL COMMENT 'Ej: Cámara Fría A - Depósito Subregional',
    cantidad_recibida INT NOT NULL DEFAULT 0 COMMENT 'Total histórico recibido del MPPS para este lote',
    cantidad_disponible INT NOT NULL DEFAULT 0 COMMENT 'Existencias libres disponibles para distribuir a centros',
    cantidad_reservada INT NOT NULL DEFAULT 0 COMMENT 'Existencias comprometidas en distribuciones programadas',
    stock_minimo_alerta INT NOT NULL DEFAULT 0 COMMENT 'Umbral mínimo para disparar reabastecimiento Macro al MPPS',
    fecha_ultimo_ingreso TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_inv_sub_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_inv_sub_lote FOREIGN KEY (id_lote)
        REFERENCES lotes_vacunas (id_lote) ON DELETE RESTRICT,
    CONSTRAINT uq_inventario_subregion_lote UNIQUE (id_subregion, id_lote),
    CONSTRAINT chk_inv_sub_cantidades CHECK (
        cantidad_recibida >= 0
        AND cantidad_disponible >= 0
        AND cantidad_reservada >= 0
        AND stock_minimo_alerta >= 0
    )
) ENGINE=InnoDB COMMENT='Control de existencias de biológicos dentro de las instalaciones de cada Subregión';

-- 14. Inventario de Biológicos por Centro de Salud (Existencias recibidas tras distribución Micro)
CREATE TABLE inventario_centro_salud (
    id_inventario_centro INT AUTO_INCREMENT PRIMARY KEY,
    id_centro_salud INT NOT NULL,
    id_lote INT NOT NULL,
    cantidad_recibida INT NOT NULL DEFAULT 0,
    cantidad_disponible INT NOT NULL DEFAULT 0,
    stock_minimo_alerta INT NOT NULL DEFAULT 0,
    fecha_ultima_recepcion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_inv_cs_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT,
    CONSTRAINT fk_inv_cs_lote FOREIGN KEY (id_lote)
        REFERENCES lotes_vacunas (id_lote) ON DELETE RESTRICT,
    CONSTRAINT uq_inventario_centro_lote UNIQUE (id_centro_salud, id_lote),
    CONSTRAINT chk_inv_cs_cantidades CHECK (
        cantidad_recibida >= 0
        AND cantidad_disponible >= 0
        AND stock_minimo_alerta >= 0
    )
) ENGINE=InnoDB COMMENT='Existencias de lotes biológicos asignados y disponibles en cada Centro de Salud';

-- 15. Dosis Aplicadas
CREATE TABLE dosis_aplicadas (
    id_dosis_aplicada BIGINT AUTO_INCREMENT PRIMARY KEY,
    id_paciente INT NOT NULL,
    id_vacuna INT NOT NULL,
    id_lote INT NOT NULL,
    id_centro_salud INT NOT NULL,
    id_personal_vacunador INT NOT NULL,
    numero_dosis INT NOT NULL COMMENT '1=1ra dosis, 2=2da dosis, etc.',
    fecha_aplicacion DATE NOT NULL,
    observaciones TEXT NULL,
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_dosis_paciente FOREIGN KEY (id_paciente)
        REFERENCES pacientes (id_paciente) ON DELETE RESTRICT,
    CONSTRAINT fk_dosis_vacuna FOREIGN KEY (id_vacuna)
        REFERENCES vacunas (id_vacuna) ON DELETE RESTRICT,
    CONSTRAINT fk_dosis_lote FOREIGN KEY (id_lote)
        REFERENCES lotes_vacunas (id_lote) ON DELETE RESTRICT,
    CONSTRAINT fk_dosis_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT,
    CONSTRAINT fk_dosis_inventario_centro FOREIGN KEY (id_centro_salud, id_lote)
        REFERENCES inventario_centro_salud (id_centro_salud, id_lote) ON DELETE RESTRICT,
    CONSTRAINT fk_dosis_personal FOREIGN KEY (id_personal_vacunador)
        REFERENCES personal_salud (id_personal) ON DELETE RESTRICT,
    CONSTRAINT uq_paciente_vacuna_dosis UNIQUE (id_paciente, id_vacuna, numero_dosis),
    CONSTRAINT chk_dosis_numero CHECK (numero_dosis > 0)
) ENGINE=InnoDB COMMENT='Historial de vacunas aplicadas por paciente, vinculadas al inventario real del centro';

-- ============================================================================
-- MÓDULO 5: REABASTECIMIENTO MACRO (MPPS) Y DISTRIBUCIÓN MICRO (SUBREGIÓN <-> CENTROS)
-- ============================================================================

-- 16. [MACRO] Solicitudes / Reportes Escritos de Reabastecimiento de Subregión hacia el MPPS
CREATE TABLE solicitudes_reabastecimiento_mpps (
    id_solicitud_mpps INT AUTO_INCREMENT PRIMARY KEY,
    codigo_solicitud VARCHAR(40) NOT NULL UNIQUE COMMENT 'Ej: SOL-MPPS-2026-0001',
    numero_oficio VARCHAR(60) NOT NULL UNIQUE COMMENT 'Número del oficio o escrito formal dirigido al MPPS',
    id_subregion INT NOT NULL,
    id_usuario_emisor INT NOT NULL COMMENT 'Usuario SUBREGION que emite el escrito al Ente Maestro',
    fecha_emision DATE NOT NULL,
    periodo_cobertura_inicio DATE NOT NULL,
    periodo_cobertura_fin DATE NOT NULL,
    justificacion_necesidad TEXT NOT NULL COMMENT 'Sustento de necesidades epidemiológicas y demográficas a cubrir',
    documento_escrito_url VARCHAR(255) NULL COMMENT 'Ruta o URL del escrito/reporte oficial enviado al MPPS (PDF)',
    estatus ENUM(
        'BORRADOR',
        'EMITIDA_MPPS',
        'EN_REVISION_MPPS',
        'APROBADA_PARCIAL',
        'APROBADA_TOTAL',
        'RECIBIDA',
        'RECHAZADA'
    ) NOT NULL DEFAULT 'BORRADOR',
    fecha_respuesta_mpps DATE NULL,
    observaciones_mpps TEXT NULL,
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    actualizado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_sol_mpps_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_sol_mpps_usuario FOREIGN KEY (id_usuario_emisor)
        REFERENCES usuarios (id_usuario) ON DELETE RESTRICT,
    CONSTRAINT chk_sol_mpps_periodo CHECK (periodo_cobertura_fin >= periodo_cobertura_inicio)
) ENGINE=InnoDB COMMENT='[MACRO] Reportes/escritos formales emitidos por las Subregiones al MPPS para reabastecimiento';

-- 17. [MACRO] Detalle de Biológicos Solicitados al MPPS
CREATE TABLE detalle_solicitud_mpps (
    id_detalle_mpps INT AUTO_INCREMENT PRIMARY KEY,
    id_solicitud_mpps INT NOT NULL,
    id_vacuna INT NOT NULL,
    stock_actual_subregion INT NOT NULL DEFAULT 0 COMMENT 'Existencia en almacén subregional al momento del escrito',
    demanda_proyectada INT NOT NULL COMMENT 'Necesidad total calculada según demografía y peticiones micro factibles',
    cantidad_solicitada INT NOT NULL,
    cantidad_aprobada_mpps INT NULL,
    cantidad_recibida INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_det_mpps_solicitud FOREIGN KEY (id_solicitud_mpps)
        REFERENCES solicitudes_reabastecimiento_mpps (id_solicitud_mpps) ON DELETE CASCADE,
    CONSTRAINT fk_det_mpps_vacuna FOREIGN KEY (id_vacuna)
        REFERENCES vacunas (id_vacuna) ON DELETE RESTRICT,
    CONSTRAINT uq_solicitud_mpps_vacuna UNIQUE (id_solicitud_mpps, id_vacuna),
    CONSTRAINT chk_det_mpps_cantidades CHECK (
        stock_actual_subregion >= 0
        AND demanda_proyectada >= 0
        AND cantidad_solicitada > 0
        AND (cantidad_aprobada_mpps IS NULL OR cantidad_aprobada_mpps >= 0)
        AND cantidad_recibida >= 0
    )
) ENGINE=InnoDB COMMENT='[MACRO] Desglose de cantidades de material biológico solicitado al MPPS por vacuna';

-- 18. [MICRO] Peticiones Digitales de Biológicos (Centro de Salud -> Subregión dentro de AU)
CREATE TABLE peticiones_biologicos_centro (
    id_peticion INT AUTO_INCREMENT PRIMARY KEY,
    codigo_peticion VARCHAR(40) NOT NULL UNIQUE COMMENT 'Ej: PET-CS-2026-0001',
    id_centro_salud INT NOT NULL,
    id_subregion INT NOT NULL COMMENT 'Subregión competente a la cual se dirige la petición',
    id_usuario_solicitante INT NOT NULL COMMENT 'Usuario del Centro de Salud que emite la petición digital en AU',
    fecha_peticion TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    prioridad ENUM('NORMAL', 'ALTA', 'EMERGENCIA_EPIDEMIOLOGICA') NOT NULL DEFAULT 'NORMAL',
    justificacion TEXT NULL,
    estatus ENUM(
        'EN_EVALUACION',
        'RECHAZADA_FACTIBILIDAD',
        'RECIBIDA_SUBREGION',
        'EN_ESPERA_MACRO',
        'APROBADA_DISTRIBUCION',
        'DESPACHADA_PARCIAL',
        'COMPLETADA',
        'CANCELADA'
    ) NOT NULL DEFAULT 'EN_EVALUACION' COMMENT 'Solo pasa a RECIBIDA_SUBREGION o posteriores si es_factible = TRUE',
    id_solicitud_mpps INT NULL COMMENT 'Vinculación con solicitud Macro al MPPS si motiva reabastecimiento',
    actualizado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_pet_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT,
    CONSTRAINT fk_pet_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_pet_usuario FOREIGN KEY (id_usuario_solicitante)
        REFERENCES usuarios (id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_pet_solicitud_mpps FOREIGN KEY (id_solicitud_mpps)
        REFERENCES solicitudes_reabastecimiento_mpps (id_solicitud_mpps) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='[MICRO] Peticiones digitales dentro de AU emitidas por Centros de Salud hacia su Subregión';

-- 19. [MICRO] Detalle de Biológicos en la Petición del Centro de Salud
CREATE TABLE detalle_peticion_centro (
    id_detalle_peticion INT AUTO_INCREMENT PRIMARY KEY,
    id_peticion INT NOT NULL,
    id_vacuna INT NOT NULL,
    stock_actual_centro INT NOT NULL DEFAULT 0,
    cantidad_solicitada INT NOT NULL,
    cantidad_factible_maxima INT NULL COMMENT 'Cantidad máxima factible calculada con base en demografía territorial',
    cantidad_aprobada INT NULL,
    cantidad_despachada INT NOT NULL DEFAULT 0,
    CONSTRAINT fk_det_pet_peticion FOREIGN KEY (id_peticion)
        REFERENCES peticiones_biologicos_centro (id_peticion) ON DELETE CASCADE,
    CONSTRAINT fk_det_pet_vacuna FOREIGN KEY (id_vacuna)
        REFERENCES vacunas (id_vacuna) ON DELETE RESTRICT,
    CONSTRAINT uq_peticion_vacuna UNIQUE (id_peticion, id_vacuna),
    CONSTRAINT chk_det_pet_cantidades CHECK (
        stock_actual_centro >= 0
        AND cantidad_solicitada > 0
        AND (cantidad_factible_maxima IS NULL OR cantidad_factible_maxima >= 0)
        AND (cantidad_aprobada IS NULL OR cantidad_aprobada >= 0)
        AND cantidad_despachada >= 0
    )
) ENGINE=InnoDB COMMENT='[MICRO] Cantidades por vacuna solicitadas, validadas y aprobadas para un Centro de Salud';

-- 20. [MICRO] Análisis Previo de Factibilidad Demográfica (Compuerta obligatoria "si y solo si")
CREATE TABLE analisis_factibilidad_demografica (
    id_analisis INT AUTO_INCREMENT PRIMARY KEY,
    id_peticion INT NOT NULL UNIQUE,
    id_estadistica INT NOT NULL COMMENT 'Referencia obligatoria a las estadísticas demográficas del territorio del centro',
    id_usuario_evaluador INT NULL COMMENT 'Usuario SUBREGION evaluador o NULL si es dictamen automático de AU',
    poblacion_objetivo_evaluada INT NOT NULL COMMENT 'Población objetivo territorial considerada en el análisis',
    dosis_aplicadas_territorio INT NOT NULL DEFAULT 0 COMMENT 'Dosis ya aplicadas en el territorio en el período analizado',
    brecha_cobertura_estimada INT NOT NULL DEFAULT 0 COMMENT 'Déficit de dosis respecto a la meta demográfica',
    stock_subregion_evaluado INT NOT NULL DEFAULT 0 COMMENT 'Existencias disponibles en la Subregión al evaluar',
    porcentaje_factibilidad DECIMAL(5,2) NOT NULL COMMENT 'Índice de factibilidad territorial (0.00 - 100.00)',
    es_factible BOOLEAN NOT NULL COMMENT 'TRUE: factible -> habilita recepción y distribución; FALSE: no factible -> rechazo',
    requiere_reabastecimiento_macro BOOLEAN NOT NULL DEFAULT FALSE
        COMMENT 'TRUE si es factible demográficamente pero requiere activar solicitud Macro al MPPS',
    dictamen_tecnico TEXT NOT NULL COMMENT 'Justificación analítica del resultado demográfico y logístico',
    fecha_analisis TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_analisis_peticion FOREIGN KEY (id_peticion)
        REFERENCES peticiones_biologicos_centro (id_peticion) ON DELETE CASCADE,
    CONSTRAINT fk_analisis_estadistica FOREIGN KEY (id_estadistica)
        REFERENCES estadisticas_demograficas (id_estadistica) ON DELETE RESTRICT,
    CONSTRAINT fk_analisis_evaluador FOREIGN KEY (id_usuario_evaluador)
        REFERENCES usuarios (id_usuario) ON DELETE SET NULL,
    CONSTRAINT chk_analisis_metricas CHECK (
        poblacion_objetivo_evaluada >= 0
        AND dosis_aplicadas_territorio >= 0
        AND brecha_cobertura_estimada >= 0
        AND stock_subregion_evaluado >= 0
        AND porcentaje_factibilidad >= 0.00
        AND porcentaje_factibilidad <= 100.00
    )
) ENGINE=InnoDB COMMENT='[MICRO] Evaluación previa obligatoria de factibilidad según demografía del territorio';

-- 21. [MICRO] Órdenes de Distribución de Biológicos (Subregión -> Centro de Salud)
CREATE TABLE distribuciones_subregion_centro (
    id_distribucion INT AUTO_INCREMENT PRIMARY KEY,
    codigo_distribucion VARCHAR(40) NOT NULL UNIQUE COMMENT 'Ej: DIST-2026-0001',
    id_peticion INT NOT NULL,
    id_analisis INT NOT NULL COMMENT 'Exige existencia previa de análisis demográfico factible',
    id_subregion INT NOT NULL,
    id_centro_salud INT NOT NULL,
    id_usuario_despacha INT NOT NULL COMMENT 'Usuario SUBREGION que autoriza y despacha el biológico',
    id_usuario_recibe INT NULL COMMENT 'Usuario del Centro de Salud que confirma recepción',
    fecha_despacho TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    fecha_recepcion TIMESTAMP NULL,
    estatus ENUM('PROGRAMADA', 'EN_TRANSITO', 'RECIBIDA', 'ANULADA') NOT NULL DEFAULT 'PROGRAMADA',
    observaciones TEXT NULL,
    CONSTRAINT fk_dist_peticion FOREIGN KEY (id_peticion)
        REFERENCES peticiones_biologicos_centro (id_peticion) ON DELETE RESTRICT,
    CONSTRAINT fk_dist_analisis FOREIGN KEY (id_analisis)
        REFERENCES analisis_factibilidad_demografica (id_analisis) ON DELETE RESTRICT,
    CONSTRAINT fk_dist_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_dist_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT,
    CONSTRAINT fk_dist_despacha FOREIGN KEY (id_usuario_despacha)
        REFERENCES usuarios (id_usuario) ON DELETE RESTRICT,
    CONSTRAINT fk_dist_recibe FOREIGN KEY (id_usuario_recibe)
        REFERENCES usuarios (id_usuario) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='[MICRO] Despachos de biológicos desde el almacén subregional hacia Centros de Salud';

-- 22. [MICRO] Detalle de Lotes Despachados por Distribución
CREATE TABLE detalle_distribucion_centro (
    id_detalle_distribucion INT AUTO_INCREMENT PRIMARY KEY,
    id_distribucion INT NOT NULL,
    id_lote INT NOT NULL,
    cantidad_despachada INT NOT NULL,
    cantidad_recibida INT NULL,
    temperatura_transporte_c DECIMAL(4,1) NULL COMMENT 'Temperatura registrada durante traslado de cadena de frío',
    CONSTRAINT fk_det_dist_distribucion FOREIGN KEY (id_distribucion)
        REFERENCES distribuciones_subregion_centro (id_distribucion) ON DELETE CASCADE,
    CONSTRAINT fk_det_dist_lote FOREIGN KEY (id_lote)
        REFERENCES lotes_vacunas (id_lote) ON DELETE RESTRICT,
    CONSTRAINT uq_distribucion_lote UNIQUE (id_distribucion, id_lote),
    CONSTRAINT chk_det_dist_cant CHECK (
        cantidad_despachada > 0
        AND (cantidad_recibida IS NULL OR cantidad_recibida >= 0)
    )
) ENGINE=InnoDB COMMENT='[MICRO] Lotes específicos y cantidades entregadas en cada orden de distribución';

-- 23. Kardex / Trazabilidad de Movimientos de Inventario (Macro y Micro)
CREATE TABLE movimientos_inventario (
    id_movimiento BIGINT AUTO_INCREMENT PRIMARY KEY,
    tipo_movimiento ENUM(
        'INGRESO_MPPS',
        'DESPACHO_A_CENTRO',
        'RECEPCION_EN_CENTRO',
        'APLICACION_DOSIS',
        'DEVOLUCION_A_SUBREGION',
        'MERMA_CADENA_FRIO',
        'BAJA_VENCIMIENTO',
        'AJUSTE_INVENTARIO'
    ) NOT NULL,
    id_lote INT NOT NULL,
    id_subregion INT NULL,
    id_centro_salud INT NULL,
    id_solicitud_mpps INT NULL COMMENT 'Referencia Macro cuando el movimiento proviene de reabastecimiento MPPS',
    id_distribucion INT NULL COMMENT 'Referencia Micro cuando el movimiento corresponde a distribución a centro',
    cantidad INT NOT NULL COMMENT 'Positivo para ingresos, negativo para egresos/mermas/aplicaciones',
    id_usuario_responsable INT NOT NULL,
    observaciones TEXT NULL,
    fecha_movimiento TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_mov_lote FOREIGN KEY (id_lote)
        REFERENCES lotes_vacunas (id_lote) ON DELETE RESTRICT,
    CONSTRAINT fk_mov_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_mov_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT,
    CONSTRAINT fk_mov_solicitud_mpps FOREIGN KEY (id_solicitud_mpps)
        REFERENCES solicitudes_reabastecimiento_mpps (id_solicitud_mpps) ON DELETE SET NULL,
    CONSTRAINT fk_mov_distribucion FOREIGN KEY (id_distribucion)
        REFERENCES distribuciones_subregion_centro (id_distribucion) ON DELETE SET NULL,
    CONSTRAINT fk_mov_usuario FOREIGN KEY (id_usuario_responsable)
        REFERENCES usuarios (id_usuario) ON DELETE RESTRICT,
    CONSTRAINT chk_mov_cantidad_no_cero CHECK (cantidad <> 0),
    CONSTRAINT chk_mov_ubicacion CHECK (id_subregion IS NOT NULL OR id_centro_salud IS NOT NULL)
) ENGINE=InnoDB COMMENT='Kardex auditable de entradas, salidas, distribuciones y mermas de biológicos';

-- ============================================================================
-- MÓDULO 6: CERTIFICADOS DE SALUD Y EVALUACIONES CLÍNICAS
-- ============================================================================

-- 24. Certificados de Salud Ocupacional
CREATE TABLE certificados_salud (
    id_certificado INT AUTO_INCREMENT PRIMARY KEY,
    codigo_certificado VARCHAR(50) NOT NULL UNIQUE COMMENT 'Ej: CERT-2026-0001',
    id_paciente INT NOT NULL,
    id_medico_examinador INT NOT NULL,
    id_centro_salud INT NOT NULL,
    ocupacion_puesto VARCHAR(150) NOT NULL COMMENT 'Ej: Manipulación de alimentos, Comercio, Docencia',
    fecha_emision DATE NOT NULL,
    fecha_vencimiento DATE NOT NULL,
    dictamen_aptitud ENUM('APTO', 'NO_APTO', 'PENDIENTE') NOT NULL DEFAULT 'PENDIENTE',
    observaciones TEXT NULL,
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_cert_paciente FOREIGN KEY (id_paciente)
        REFERENCES pacientes (id_paciente) ON DELETE RESTRICT,
    CONSTRAINT fk_cert_medico FOREIGN KEY (id_medico_examinador)
        REFERENCES personal_salud (id_personal) ON DELETE RESTRICT,
    CONSTRAINT fk_cert_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT,
    CONSTRAINT chk_cert_fechas CHECK (fecha_vencimiento >= fecha_emision)
) ENGINE=InnoDB COMMENT='Certificados de salud laboral expedidos a ciudadanos';

-- 25. Exámenes Clínicos y Archivos Adjuntos del Certificado
CREATE TABLE examenes_certificado (
    id_examen INT AUTO_INCREMENT PRIMARY KEY,
    id_certificado INT NOT NULL,
    tipo_examen ENUM(
        'HEMATOLOGIA_GLICEMIA',
        'COPROPARASITOLOGICO_UROLOGICO',
        'VDRL_VIH',
        'EXUDADO_FARINGEO_PIEL',
        'CITOLOGIA_VAGINAL',
        'INMUNIZACION_PREVIA'
    ) NOT NULL,
    resultado VARCHAR(100) NULL COMMENT 'Ej: Normal, No Reactivo, Negativo',
    archivo_adjunto_url VARCHAR(255) NULL COMMENT 'Ruta relativa o URL del informe adjunto',
    fecha_examen DATE NOT NULL,
    CONSTRAINT fk_examen_certificado FOREIGN KEY (id_certificado)
        REFERENCES certificados_salud (id_certificado) ON DELETE CASCADE
) ENGINE=InnoDB COMMENT='Resultados y soportes documentales de pruebas clínicas para certificados';

-- ============================================================================
-- REGLAS DE NEGOCIO EN BASE DE DATOS (TRIGGERS DE INTEGRIDAD MACRO / MICRO)
-- ============================================================================
DELIMITER //

-- Regla 1: Un Centro de Salud solo puede dirigir peticiones a su Subregión competente
CREATE TRIGGER trg_peticion_validar_jurisdiccion
BEFORE INSERT ON peticiones_biologicos_centro
FOR EACH ROW
BEGIN
    DECLARE v_subregion_centro INT;

    SELECT id_subregion INTO v_subregion_centro
    FROM centros_salud
    WHERE id_centro_salud = NEW.id_centro_salud;

    IF v_subregion_centro IS NULL OR v_subregion_centro <> NEW.id_subregion THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Error de jurisdicción: el Centro de Salud solo puede emitir peticiones a su Subregión competente.';
    END IF;
END //

-- Regla 2: El análisis de factibilidad debe evaluar las estadísticas demográficas del territorio específico del centro
CREATE TRIGGER trg_analisis_validar_territorio
BEFORE INSERT ON analisis_factibilidad_demografica
FOR EACH ROW
BEGIN
    DECLARE v_parroquia_centro INT;
    DECLARE v_parroquia_estadistica INT;

    SELECT cs.id_parroquia INTO v_parroquia_centro
    FROM peticiones_biologicos_centro p
    INNER JOIN centros_salud cs ON cs.id_centro_salud = p.id_centro_salud
    WHERE p.id_peticion = NEW.id_peticion;

    SELECT id_parroquia INTO v_parroquia_estadistica
    FROM estadisticas_demograficas
    WHERE id_estadistica = NEW.id_estadistica;

    IF v_parroquia_centro IS NULL OR v_parroquia_estadistica IS NULL OR v_parroquia_centro <> v_parroquia_estadistica THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Error territorial: el análisis de factibilidad debe usar las estadísticas demográficas de la parroquia del Centro de Salud solicitante.';
    END IF;
END //

-- Regla 3: Compuerta "si y solo si" - La Subregión solo recibe/procesa peticiones demográficamente factibles
CREATE TRIGGER trg_peticion_validar_factibilidad_recepcion
BEFORE UPDATE ON peticiones_biologicos_centro
FOR EACH ROW
BEGIN
    DECLARE v_es_factible TINYINT DEFAULT NULL;

    IF NEW.estatus IN ('RECIBIDA_SUBREGION', 'EN_ESPERA_MACRO', 'APROBADA_DISTRIBUCION', 'DESPACHADA_PARCIAL', 'COMPLETADA') THEN
        SELECT MAX(es_factible) INTO v_es_factible
        FROM analisis_factibilidad_demografica
        WHERE id_peticion = NEW.id_peticion;

        IF v_es_factible IS NULL OR v_es_factible = 0 THEN
            SIGNAL SQLSTATE '45000'
                SET MESSAGE_TEXT = 'Regla Micro incumplida: la petición solo puede ser recibida o aprobada por la Subregión si existe un análisis demográfico previo con es_factible = TRUE.';
        END IF;
    END IF;
END //

-- Regla 4: No se puede emitir una orden de distribución sin análisis factible coherente con la petición y jurisdicción
CREATE TRIGGER trg_distribucion_validar_factibilidad
BEFORE INSERT ON distribuciones_subregion_centro
FOR EACH ROW
BEGIN
    DECLARE v_peticion_analisis INT;
    DECLARE v_es_factible BOOLEAN;
    DECLARE v_subregion_centro INT;

    SELECT id_peticion, es_factible INTO v_peticion_analisis, v_es_factible
    FROM analisis_factibilidad_demografica
    WHERE id_analisis = NEW.id_analisis;

    IF v_peticion_analisis IS NULL OR v_peticion_analisis <> NEW.id_peticion OR v_es_factible <> TRUE THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Error de distribución: toda distribución Micro requiere un análisis de factibilidad demográfica aprobado (es_factible = TRUE) para la petición.';
    END IF;

    SELECT id_subregion INTO v_subregion_centro
    FROM centros_salud
    WHERE id_centro_salud = NEW.id_centro_salud;

    IF v_subregion_centro IS NULL OR v_subregion_centro <> NEW.id_subregion THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Error de jurisdicción: la Subregión solo puede distribuir biológicos a Centros de Salud bajo su competencia.';
    END IF;
END //

-- Regla 5: Validar existencias suficientes y lote vigente en la Subregión antes de despachar a un Centro de Salud
CREATE TRIGGER trg_detalle_distribucion_validar_stock
BEFORE INSERT ON detalle_distribucion_centro
FOR EACH ROW
BEGIN
    DECLARE v_id_subregion INT;
    DECLARE v_stock_disponible INT DEFAULT 0;
    DECLARE v_estatus_lote VARCHAR(20);
    DECLARE v_fecha_vencimiento DATE;

    SELECT id_subregion INTO v_id_subregion
    FROM distribuciones_subregion_centro
    WHERE id_distribucion = NEW.id_distribucion;

    SELECT estatus_lote, fecha_vencimiento INTO v_estatus_lote, v_fecha_vencimiento
    FROM lotes_vacunas
    WHERE id_lote = NEW.id_lote;

    IF v_estatus_lote <> 'ACTIVO' OR v_fecha_vencimiento < CURDATE() THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Error de lote: no se puede distribuir un lote vencido, agotado o en cuarentena.';
    END IF;

    SELECT COALESCE(SUM(cantidad_disponible), 0) INTO v_stock_disponible
    FROM inventario_subregion
    WHERE id_subregion = v_id_subregion AND id_lote = NEW.id_lote;

    IF v_stock_disponible < NEW.cantidad_despachada THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Error de inventario subregional: existencias insuficientes para despachar la cantidad solicitada; ejecute reabastecimiento Macro al MPPS.';
    END IF;
END //

DELIMITER ;

-- ============================================================================
-- VISTAS ANALÍTICAS PARA GESTIÓN DE EXISTENCIAS Y ANÁLISIS DE DISTRIBUCIÓN
-- ============================================================================

-- Vista 1: Resumen de existencias por Subregión y Vacuna con alerta de reabastecimiento Macro
CREATE VIEW vw_existencias_subregion AS
SELECT
    s.id_subregion,
    s.codigo_subregion,
    s.nombre AS subregion,
    v.id_vacuna,
    v.codigo_vacuna,
    v.nombre AS vacuna,
    COUNT(DISTINCT inv.id_lote) AS lotes_activos,
    COALESCE(SUM(inv.cantidad_disponible), 0) AS total_disponible,
    COALESCE(SUM(inv.cantidad_reservada), 0) AS total_reservado,
    COALESCE(SUM(inv.stock_minimo_alerta), 0) AS umbral_alerta_total,
    MIN(l.fecha_vencimiento) AS proximo_vencimiento,
    CASE
        WHEN COALESCE(SUM(inv.cantidad_disponible), 0) <= COALESCE(SUM(inv.stock_minimo_alerta), 0)
        THEN TRUE
        ELSE FALSE
    END AS requiere_reabastecimiento_macro
FROM inventario_subregion inv
INNER JOIN estados_subregiones s ON s.id_subregion = inv.id_subregion
INNER JOIN lotes_vacunas l ON l.id_lote = inv.id_lote
INNER JOIN vacunas v ON v.id_vacuna = l.id_vacuna
WHERE l.estatus_lote = 'ACTIVO'
GROUP BY s.id_subregion, s.codigo_subregion, s.nombre, v.id_vacuna, v.codigo_vacuna, v.nombre;

-- Vista 2: Análisis territorial de cobertura, demografía y existencias para priorizar distribución Micro
CREATE VIEW vw_analisis_territorial_distribucion AS
SELECT
    s.id_subregion,
    s.nombre AS subregion,
    m.id_municipio,
    m.nombre AS municipio,
    p.id_parroquia,
    p.nombre AS parroquia,
    cs.id_centro_salud,
    cs.nombre AS centro_salud,
    cs.tipo_centro,
    cs.capacidad_cadena_frio,
    ed.id_estadistica,
    ed.anio_referencia,
    ed.poblacion_total,
    ed.poblacion_objetivo_vacunacion,
    ed.cobertura_actual_pct,
    COALESCE(inv_cs.stock_disponible_centro, 0) AS stock_disponible_centro,
    COALESCE(dos_cs.dosis_aplicadas_centro, 0) AS dosis_aplicadas_centro,
    GREATEST(ed.poblacion_objetivo_vacunacion - COALESCE(dos_cs.dosis_aplicadas_centro, 0), 0) AS brecha_demografica_estimada
FROM centros_salud cs
INNER JOIN estados_subregiones s ON s.id_subregion = cs.id_subregion
INNER JOIN parroquias p ON p.id_parroquia = cs.id_parroquia
INNER JOIN municipios m ON m.id_municipio = p.id_municipio
LEFT JOIN (
    SELECT ed1.*
    FROM estadisticas_demograficas ed1
    INNER JOIN (
        SELECT id_parroquia, MAX(anio_referencia) AS max_anio
        FROM estadisticas_demograficas
        GROUP BY id_parroquia
    ) latest ON latest.id_parroquia = ed1.id_parroquia AND latest.max_anio = ed1.anio_referencia
) ed ON ed.id_parroquia = cs.id_parroquia
LEFT JOIN (
    SELECT id_centro_salud, SUM(cantidad_disponible) AS stock_disponible_centro
    FROM inventario_centro_salud
    GROUP BY id_centro_salud
) inv_cs ON inv_cs.id_centro_salud = cs.id_centro_salud
LEFT JOIN (
    SELECT id_centro_salud, COUNT(*) AS dosis_aplicadas_centro
    FROM dosis_aplicadas
    GROUP BY id_centro_salud
) dos_cs ON dos_cs.id_centro_salud = cs.id_centro_salud
WHERE cs.estatus = 'ACTIVO';

-- ============================================================================
-- ÍNDICES ESTRATÉGICOS PARA OPTIMIZACIÓN DE CONSULTAS
-- ============================================================================
CREATE INDEX idx_demografia_parroquia_anio ON estadisticas_demograficas (id_parroquia, anio_referencia);
CREATE INDEX idx_centros_subregion_parroquia ON centros_salud (id_subregion, id_parroquia);
CREATE INDEX idx_personal_cedula ON personal_salud (cedula);
CREATE INDEX idx_personal_ambito ON personal_salud (ambito_adscripcion, id_subregion, id_centro_salud);
CREATE INDEX idx_pacientes_cedula ON pacientes (cedula);
CREATE INDEX idx_lotes_vencimiento ON lotes_vacunas (fecha_vencimiento, estatus_lote);
CREATE INDEX idx_inv_subregion_stock ON inventario_subregion (id_subregion, cantidad_disponible);
CREATE INDEX idx_inv_centro_stock ON inventario_centro_salud (id_centro_salud, cantidad_disponible);
CREATE INDEX idx_dosis_paciente_fecha ON dosis_aplicadas (id_paciente, fecha_aplicacion);
CREATE INDEX idx_sol_mpps_subregion_estatus ON solicitudes_reabastecimiento_mpps (id_subregion, estatus, fecha_emision);
CREATE INDEX idx_peticiones_subregion_estatus ON peticiones_biologicos_centro (id_subregion, estatus, fecha_peticion);
CREATE INDEX idx_analisis_factible ON analisis_factibilidad_demografica (es_factible, requiere_reabastecimiento_macro);
CREATE INDEX idx_distribuciones_subregion_centro ON distribuciones_subregion_centro (id_subregion, id_centro_salud, estatus);
CREATE INDEX idx_movimientos_lote_fecha ON movimientos_inventario (id_lote, fecha_movimiento);
CREATE INDEX idx_certificados_paciente ON certificados_salud (id_paciente);
CREATE INDEX idx_auditoria_fecha ON auditoria_seguridad (fecha_hora);

-- ============================================================================
-- DATOS SEMILLA (SEEDS): CATÁLOGOS INICIALES
-- ============================================================================

INSERT INTO roles (codigo_rol, descripcion) VALUES
('MASTER', 'Gobernanza Nacional (MPPS) y Macro-Estadísticas'),
('SUBREGION', 'Epidemiólogo y Coordinador Subregional (Gestión de Inventario, Factibilidad y Reabastecimiento)'),
('COORDINADOR_CS', 'Coordinador de Centro de Salud (Emisión de Peticiones Micro y Gestión Local)'),
('OPERADOR_VAC', 'Operador de Inmunización y Vacunador'),
('REGISTRADOR', 'Registrador y Admisión de Pacientes'),
('MEDICO_EXAMINADOR', 'Médico Certificador de Salud');

INSERT INTO vacunas (codigo_vacuna, nombre, descripcion, total_dosis_recomendadas, grupo_etario_objetivo) VALUES
('BCG', 'BCG', 'Vacuna contra la tuberculosis', 1, 'INFANTIL_0_5'),
('POLIO', 'Antipolio', 'Vacuna oral/inyectable contra la poliomielitis', 3, 'INFANTIL_0_5'),
('DTP', 'Triple Bacteriana', 'Difteria, Tétanos y Tos Ferina', 3, 'INFANTIL_0_5'),
('SRP', 'Trivalente Viral', 'Sarampión, Rubéola y Parotiditis', 2, 'INFANTIL_0_5'),
('PENTA', 'Pentavalente', 'DTP + Hepatitis B + Hib', 3, 'INFANTIL_0_5'),
('TT', 'Toxoide Tetánica', 'Prevención del tétanos y difteria', 5, 'POBLACION_GENERAL'),
('HEP-B', 'Antihepatitis B', 'Inmunización contra Hepatitis B', 3, 'POBLACION_GENERAL'),
('FA', 'Antiamarílica', 'Vacuna contra la fiebre amarilla', 1, 'POBLACION_GENERAL'),
('HIB', 'Anti Haemophilus', 'Haemophilus influenzae tipo b', 3, 'INFANTIL_0_5');
