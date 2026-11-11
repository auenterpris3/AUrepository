-- ============================================================================
-- PROYECTO: AU Corporation
-- SISTEMA: Gestión de Inmunización, Certificación de Salud y Auditoría
-- SCRIPT: Definición del Esquema de Base de Datos (DDL) y Datos Semilla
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

DROP TABLE IF EXISTS examenes_certificado;
DROP TABLE IF EXISTS certificados_salud;
DROP TABLE IF EXISTS dosis_aplicadas;
DROP TABLE IF EXISTS lotes_vacunas;
DROP TABLE IF EXISTS vacunas;
DROP TABLE IF EXISTS pacientes;
DROP TABLE IF EXISTS auditoria_seguridad;
DROP TABLE IF EXISTS usuarios;
DROP TABLE IF EXISTS personal_salud;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS centros_salud;
DROP TABLE IF EXISTS parroquias;
DROP TABLE IF EXISTS municipios;
DROP TABLE IF EXISTS estados_subregiones;

SET FOREIGN_KEY_CHECKS = 1;

-- ============================================================================
-- MÓDULO 1: DIVISIÓN GEOGRÁFICA Y SANITARIA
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

-- 4. Centros de Salud (Hospitales, CDI, Ambulatorios)
CREATE TABLE centros_salud (
    id_centro_salud INT AUTO_INCREMENT PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL COMMENT 'Ej: CDI Che Guevara, Ambulatorio Central, Hospital Ranuarez',
    tipo_centro ENUM('CDI', 'AMBULATORIO', 'HOSPITAL', 'CLINICA_POPULAR') NOT NULL DEFAULT 'AMBULATORIO',
    direccion TEXT NOT NULL,
    telefono VARCHAR(25) NULL,
    id_subregion INT NOT NULL,
    id_parroquia INT NULL,
    estatus ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_centro_subregion FOREIGN KEY (id_subregion)
        REFERENCES estados_subregiones (id_subregion) ON DELETE RESTRICT,
    CONSTRAINT fk_centro_parroquia FOREIGN KEY (id_parroquia)
        REFERENCES parroquias (id_parroquia) ON DELETE SET NULL
) ENGINE=InnoDB COMMENT='Establecimientos de salud donde se aplican vacunas y emiten certificados';

-- ============================================================================
-- MÓDULO 2: ACCESOS, PERSONAL Y AUDITORÍA DE SEGURIDAD
-- ============================================================================

-- 5. Roles del Sistema (RBAC)
CREATE TABLE roles (
    id_rol INT AUTO_INCREMENT PRIMARY KEY,
    codigo_rol VARCHAR(30) NOT NULL UNIQUE COMMENT 'MASTER, SUBREGION, COORDINADOR_CS, OPERADOR_VAC, REGISTRADOR, MEDICO_EXAMINADOR',
    descripcion VARCHAR(150) NOT NULL
) ENGINE=InnoDB COMMENT='Catálogo de roles y permisos de acceso';

-- 6. Personal de Salud asignado a los Centros
CREATE TABLE personal_salud (
    id_personal INT AUTO_INCREMENT PRIMARY KEY,
    cedula VARCHAR(20) NOT NULL UNIQUE,
    primer_nombre VARCHAR(60) NOT NULL,
    segundo_nombre VARCHAR(60) NULL,
    primer_apellido VARCHAR(60) NOT NULL,
    segundo_apellido VARCHAR(60) NULL,
    sexo ENUM('Femenino', 'Masculino') NOT NULL,
    fecha_nacimiento DATE NOT NULL,
    profesion VARCHAR(100) NULL COMMENT 'Ej: Médico Cirujano, Lic. en Enfermería',
    cargo VARCHAR(100) NULL COMMENT 'Ej: Vacunador, Coordinador, Registrador',
    correo VARCHAR(120) NOT NULL UNIQUE,
    telefono VARCHAR(30) NULL,
    id_centro_salud INT NOT NULL,
    estatus ENUM('ACTIVO', 'INACTIVO') NOT NULL DEFAULT 'ACTIVO',
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_personal_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT
) ENGINE=InnoDB COMMENT='Trabajadores de salud asignados a los centros';

-- 7. Cuentas de Acceso (Usuarios)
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

-- 8. Bitácora de Auditoría de Seguridad (Security Log)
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

-- 9. Ficha de Pacientes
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
-- MÓDULO 4: ESQUEMA DE VACUNAS Y DOSIS APLICADAS
-- ============================================================================

-- 10. Catálogo de Vacunas
CREATE TABLE vacunas (
    id_vacuna INT AUTO_INCREMENT PRIMARY KEY,
    codigo_vacuna VARCHAR(30) NOT NULL UNIQUE COMMENT 'Ej: BCG, POLIO, DTP, SRP, PENTA, TT, HEP-B, FA, HIB',
    nombre VARCHAR(100) NOT NULL,
    descripcion TEXT NULL,
    total_dosis_recomendadas INT NOT NULL DEFAULT 1,
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB COMMENT='Catálogo nacional de biológicos e inmunizaciones';

-- 11. Lotes de Vacunas por Centro de Salud
CREATE TABLE lotes_vacunas (
    id_lote INT AUTO_INCREMENT PRIMARY KEY,
    codigo_lote VARCHAR(50) NOT NULL UNIQUE,
    id_vacuna INT NOT NULL,
    id_centro_salud INT NOT NULL,
    fabricante VARCHAR(100) NULL,
    fecha_fabricacion DATE NULL,
    fecha_vencimiento DATE NOT NULL,
    cantidad_disponible INT NOT NULL DEFAULT 0,
    creado_el TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_lote_vacuna FOREIGN KEY (id_vacuna)
        REFERENCES vacunas (id_vacuna) ON DELETE RESTRICT,
    CONSTRAINT fk_lote_centro FOREIGN KEY (id_centro_salud)
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT
) ENGINE=InnoDB COMMENT='Trazabilidad e inventario de lotes biológicos por centro';

-- 12. Dosis Aplicadas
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
    CONSTRAINT fk_dosis_personal FOREIGN KEY (id_personal_vacunador)
        REFERENCES personal_salud (id_personal) ON DELETE RESTRICT,
    CONSTRAINT uq_paciente_vacuna_dosis UNIQUE (id_paciente, id_vacuna, numero_dosis)
) ENGINE=InnoDB COMMENT='Historial de vacunas aplicadas por paciente';

-- ============================================================================
-- MÓDULO 5: CERTIFICADOS DE SALUD Y EVALUACIONES CLÍNICAS
-- ============================================================================

-- 13. Certificados de Salud Ocupacional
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
        REFERENCES centros_salud (id_centro_salud) ON DELETE RESTRICT
) ENGINE=InnoDB COMMENT='Certificados de salud laboral expedidos a ciudadanos';

-- 14. Exámenes Clínicos y Archivos Adjuntos del Certificado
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
-- ÍNDICES ESTRATÉGICOS PARA OPTIMIZACIÓN DE CONSULTAS
-- ============================================================================
CREATE INDEX idx_pacientes_cedula ON pacientes (cedula);
CREATE INDEX idx_personal_cedula ON personal_salud (cedula);
CREATE INDEX idx_dosis_paciente_fecha ON dosis_aplicadas (id_paciente, fecha_aplicacion);
CREATE INDEX idx_lotes_vencimiento ON lotes_vacunas (fecha_vencimiento);
CREATE INDEX idx_certificados_paciente ON certificados_salud (id_paciente);
CREATE INDEX idx_auditoria_fecha ON auditoria_seguridad (fecha_hora);

-- ============================================================================
-- DATOS SEMILLA (SEEDS): CATÁLOGOS INICIALES
-- ============================================================================

INSERT INTO roles (codigo_rol, descripcion) VALUES
('MASTER', 'Gobernanza Nacional y Macro-Estadísticas'),
('SUBREGION', 'Epidemiólogo y Coordinador Subregional'),
('COORDINADOR_CS', 'Coordinador de Centro de Salud'),
('OPERADOR_VAC', 'Operador de Inmunización y Vacunador'),
('REGISTRADOR', 'Registrador y Admisión de Pacientes'),
('MEDICO_EXAMINADOR', 'Médico Certificador de Salud');

INSERT INTO vacunas (codigo_vacuna, nombre, descripcion, total_dosis_recomendadas) VALUES
('BCG', 'BCG', 'Vacuna contra la tuberculosis', 1),
('POLIO', 'Antipolio', 'Vacuna oral/inyectable contra la poliomielitis', 3),
('DTP', 'Triple Bacteriana', 'Difteria, Tétanos y Tos Ferina', 3),
('SRP', 'Trivalente Viral', 'Sarampión, Rubéola y Parotiditis', 2),
('PENTA', 'Pentavalente', 'DTP + Hepatitis B + Hib', 3),
('TT', 'Toxoide Tetánica', 'Prevención del tétanos y difteria', 5),
('HEP-B', 'Antihepatitis B', 'Inmunización contra Hepatitis B', 3),
('FA', 'Antiamarílica', 'Vacuna contra la fiebre amarilla', 1),
('HIB', 'Anti Haemophilus', 'Haemophilus influenzae tipo b', 3);
