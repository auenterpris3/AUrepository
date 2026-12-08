-- ============================================================================
-- AU CORPORATION — SEMILLA DE CUENTA ÚNICA MASTER (ENTE MAESTRO / MPPS)
-- Archivo: database/seeds/02_usuario_master.sql
--
-- SEGURIDAD:
-- - Las credenciales del perfil MASTER NO se precargan ni se muestran en la UI.
-- - Solo existe una cuenta rectora MASTER en la base de datos.
-- - Cambie la clave inicial inmediatamente después del primer despliegue con:
--   UPDATE usuarios SET password_hash = SHA2('NUEVA_CLAVE_SEGURA', 256)
--   WHERE username = 'mpps_master_au';
-- ============================================================================

USE au_corporation_db;

INSERT IGNORE INTO personal_salud (
    cedula,
    primer_nombre,
    primer_apellido,
    sexo,
    fecha_nacimiento,
    profesion,
    cargo,
    correo,
    telefono,
    ambito_adscripcion,
    id_subregion,
    id_centro_salud,
    estatus
) VALUES (
    'V-00000001',
    'Dirección',
    'Nacional MPPS',
    'Femenino',
    '1980-01-01',
    'Médico Epidemiólogo',
    'Gobernanza Nacional PAI (Master)',
    'gobernanza.nacional@mpps.gob.ve',
    '0212-0000001',
    'NACIONAL_MPPS',
    NULL,
    NULL,
    'ACTIVO'
);

INSERT IGNORE INTO usuarios (
    username,
    password_hash,
    id_personal,
    id_rol,
    activo
)
SELECT
    'mpps_master_au',
    SHA2('AU#Master2026!MPPS', 256),
    p.id_personal,
    r.id_rol,
    TRUE
FROM personal_salud p
INNER JOIN roles r ON r.codigo_rol = 'MASTER'
WHERE p.cedula = 'V-00000001';
