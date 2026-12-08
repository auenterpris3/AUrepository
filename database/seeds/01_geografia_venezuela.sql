-- ============================================================================
-- AU CORPORATION — SEMILLAS GEOGRÁFICAS (ESTADOS, MUNICIPIOS Y PARROQUIAS)
-- Archivo: database/seeds/01_geografia_venezuela.sql
-- Esquema destino: au_corporation_db (MySQL 8.0+ / MariaDB 10.5+)
-- Idempotente: Puede ejecutarse múltiples veces sin duplicar registros.
-- ============================================================================

USE au_corporation_db;

-- ----------------------------------------------------------------------------
-- 1. ESTADOS / SUBREGIONES SANITARIAS (24 Entidades Federales de Venezuela)
-- ----------------------------------------------------------------------------
INSERT INTO estados_subregiones (id_subregion, codigo_subregion, nombre) VALUES
(1,  'SUB-AMAZONAS-01',      'Amazonas'),
(2,  'SUB-ANZOATEGUI-02',    'Anzoátegui'),
(3,  'SUB-APURE-03',         'Apure'),
(4,  'SUB-ARAGUA-04',        'Aragua'),
(5,  'SUB-BARINAS-05',       'Barinas'),
(6,  'SUB-BOLIVAR-06',       'Bolívar'),
(7,  'SUB-CARABOBO-07',      'Carabobo'),
(8,  'SUB-COJEDES-08',       'Cojedes'),
(9,  'SUB-DELTA-AMACURO-09', 'Delta Amacuro'),
(10, 'SUB-DC-10',            'Distrito Capital'),
(11, 'SUB-FALCON-11',        'Falcón'),
(12, 'SUB-GUARICO-12',       'Guárico'),
(13, 'SUB-LARA-13',          'Lara'),
(14, 'SUB-MERIDA-14',        'Mérida'),
(15, 'SUB-MIRANDA-15',       'Miranda'),
(16, 'SUB-MONAGAS-16',       'Monagas'),
(17, 'SUB-NUEVA-ESPARTA-17', 'Nueva Esparta'),
(18, 'SUB-PORTUGUESA-18',    'Portuguesa'),
(19, 'SUB-SUCRE-19',         'Sucre'),
(20, 'SUB-TACHIRA-20',       'Táchira'),
(21, 'SUB-TRUJILLO-21',      'Trujillo'),
(22, 'SUB-LA-GUAIRA-22',     'La Guaira'),
(23, 'SUB-YARACUY-23',       'Yaracuy'),
(24, 'SUB-ZULIA-24',         'Zulia')
ON DUPLICATE KEY UPDATE
    nombre = VALUES(nombre);

-- ----------------------------------------------------------------------------
-- 2. MUNICIPIOS POR ESTADO / SUBREGIÓN
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO municipios (id_municipio, id_subregion, nombre) VALUES
-- Amazonas (1)
(101, 1,  'Atures'),
(102, 1,  'Atabapo'),
-- Anzoátegui (2)
(201, 2,  'Simón Bolívar'),
(202, 2,  'Sotillo'),
(203, 2,  'Simón Rodríguez'),
-- Apure (3)
(301, 3,  'San Fernando'),
(302, 3,  'Páez'),
-- Aragua (4)
(401, 4,  'Girardot'),
(402, 4,  'Santiago Mariño'),
(403, 4,  'José Félix Ribas'),
-- Barinas (5)
(501, 5,  'Barinas'),
(502, 5,  'Pedraza'),
-- Bolívar (6)
(601, 6,  'Angostura del Orinoco'),
(602, 6,  'Caroní'),
-- Carabobo (7)
(701, 7,  'Valencia'),
(702, 7,  'Naguanagua'),
(703, 7,  'Puerto Cabello'),
-- Cojedes (8)
(801, 8,  'Ezequiel Zamora'),
(802, 8,  'Tinaquillo'),
-- Delta Amacuro (9)
(901, 9,  'Tucupita'),
(902, 9,  'Casacoima'),
-- Distrito Capital (10)
(1001, 10, 'Libertador'),
-- Falcón (11)
(1101, 11, 'Miranda'),
(1102, 11, 'Carirubana'),
-- Guárico (12)
(1201, 12, 'Juan Germán Roscio'),
(1202, 12, 'Francisco de Miranda'),
(1203, 12, 'Leonardo Infante'),
(1204, 12, 'José Tadeo Monagas'),
-- Lara (13)
(1301, 13, 'Iribarren'),
(1302, 13, 'Palavecino'),
-- Mérida (14)
(1401, 14, 'Libertador'),
(1402, 14, 'Alberto Adriani'),
-- Miranda (15)
(1501, 15, 'Guaicaipuro'),
(1502, 15, 'Sucre'),
(1503, 15, 'Chacao'),
(1504, 15, 'Plaza'),
-- Monagas (16)
(1601, 16, 'Maturín'),
(1602, 16, 'Caripe'),
-- Nueva Esparta (17)
(1701, 17, 'Arismendi'),
(1702, 17, 'Mariño'),
-- Portuguesa (18)
(1801, 18, 'Guanare'),
(1802, 18, 'Páez'),
-- Sucre (19)
(1901, 19, 'Sucre'),
(1902, 19, 'Bermúdez'),
-- Táchira (20)
(2001, 20, 'San Cristóbal'),
(2002, 20, 'Cárdenas'),
-- Trujillo (21)
(2101, 21, 'Trujillo'),
(2102, 21, 'Valera'),
-- La Guaira (22)
(2201, 22, 'Vargas'),
-- Yaracuy (23)
(2301, 23, 'San Felipe'),
(2302, 23, 'Peña'),
-- Zulia (24)
(2401, 24, 'Maracaibo'),
(2402, 24, 'San Francisco'),
(2403, 24, 'Cabimas');

-- ----------------------------------------------------------------------------
-- 3. PARROQUIAS Y CIUDADES POR MUNICIPIO
-- ----------------------------------------------------------------------------
INSERT IGNORE INTO parroquias (id_parroquia, id_municipio, nombre, ciudad) VALUES
-- Amazonas
(10101, 101, 'Fernando Girón Tovar', 'Puerto Ayacucho'),
(10102, 101, 'Luis Alberto Gómez',   'Puerto Ayacucho'),
(10201, 102, 'San Fernando de Atabapo', 'San Fernando de Atabapo'),
-- Anzoátegui
(20101, 201, 'El Carmen',            'Barcelona'),
(20102, 201, 'San Cristóbal',        'Barcelona'),
(20201, 202, 'Puerto La Cruz',       'Puerto La Cruz'),
(20301, 203, 'Edmundo Barrios',      'El Tigre'),
-- Apure
(30101, 301, 'San Fernando',         'San Fernando de Apure'),
(30102, 301, 'El Recreo',            'San Fernando de Apure'),
(30201, 302, 'Guasdualito',          'Guasdualito'),
-- Aragua
(40101, 401, 'Madre María de San José', 'Maracay'),
(40102, 401, 'Las Delicias',         'Maracay'),
(40201, 402, 'Turmero',              'Turmero'),
(40301, 403, 'Juan Vicente Bolívar y Ponte', 'La Victoria'),
-- Barinas
(50101, 501, 'Barinas',              'Barinas'),
(50102, 501, 'Corazón de Jesús',     'Barinas'),
(50201, 502, 'Ciudad Bolivia',       'Ciudad Bolivia'),
-- Bolívar
(60101, 601, 'Catedral',             'Ciudad Bolívar'),
(60102, 601, 'Vista Hermosa',        'Ciudad Bolívar'),
(60201, 602, 'Unare',                'Puerto Ordaz'),
(60202, 602, 'Cachamay',             'Puerto Ordaz'),
-- Carabobo
(70101, 701, 'San José',             'Valencia'),
(70102, 701, 'Santa Rosa',           'Valencia'),
(70103, 701, 'Miguel Peña',          'Valencia'),
(70201, 702, 'Naguanagua',           'Naguanagua'),
(70301, 703, 'Unión',                'Puerto Cabello'),
-- Cojedes
(80101, 801, 'San Carlos de Austria', 'San Carlos'),
(80201, 802, 'Tinaquillo',           'Tinaquillo'),
-- Delta Amacuro
(90101, 901, 'San José',             'Tucupita'),
(90201, 902, 'Sierra Imataca',       'Sierra Imataca'),
-- Distrito Capital
(100101, 1001, 'El Valle',           'Caracas'),
(100102, 1001, 'El Recreo',          'Caracas'),
(100103, 1001, 'Catedral',           'Caracas'),
(100104, 1001, 'Sucre (Catia)',      'Caracas'),
(100105, 1001, 'La Candelaria',      'Caracas'),
-- Falcón
(110101, 1101, 'San Antonio',        'Coro'),
(110102, 1101, 'Santa Ana',          'Coro'),
(110201, 1102, 'Norte',              'Punto Fijo'),
-- Guárico
(120101, 1201, 'San Juan de los Morros', 'San Juan de los Morros'),
(120102, 1201, 'Cantagallo',         'San Juan de los Morros'),
(120103, 1201, 'Parapara',           'Parapara'),
(120201, 1202, 'Calabozo',           'Calabozo'),
(120202, 1202, 'El Rastro',          'Calabozo'),
(120301, 1203, 'Valle de la Pascua', 'Valle de la Pascua'),
(120401, 1204, 'Altagracia de Orituco', 'Altagracia de Orituco'),
-- Lara
(130101, 1301, 'Concepción',         'Barquisimeto'),
(130102, 1301, 'Catedral',           'Barquisimeto'),
(130201, 1302, 'Cabudare',           'Cabudare'),
-- Mérida
(140101, 1401, 'El Llano',           'Mérida'),
(140102, 1401, 'Milla',              'Mérida'),
(140201, 1402, 'Presidente Betancourt', 'El Vigía'),
-- Miranda
(150101, 1501, 'Los Teques',         'Los Teques'),
(150102, 1501, 'San Pedro',          'Los Teques'),
(150201, 1502, 'Petare',             'Caracas'),
(150202, 1502, 'Leoncio Martínez',   'Caracas'),
(150301, 1503, 'Chacao',             'Caracas'),
(150401, 1504, 'Guarenas',           'Guarenas'),
-- Monagas
(160101, 1601, 'Alto de los Godos',  'Maturín'),
(160102, 1601, 'San Simón',          'Maturín'),
(160201, 1602, 'Caripe',             'Caripe'),
-- Nueva Esparta
(170101, 1701, 'La Asunción',        'La Asunción'),
(170201, 1702, 'Porlamar',           'Porlamar'),
-- Portuguesa
(180101, 1801, 'Guanare',            'Guanare'),
(180201, 1802, 'Acarigua',           'Acarigua'),
-- Sucre
(190101, 1901, 'Altagracia',         'Cumaná'),
(190102, 1901, 'Valentín Valiente',  'Cumaná'),
(190201, 1902, 'Santa Catalina',     'Carúpano'),
-- Táchira
(200101, 2001, 'San Juan Bautista',  'San Cristóbal'),
(200102, 2001, 'Pedro María Morantes', 'San Cristóbal'),
(200201, 2002, 'Táriba',             'Táriba'),
-- Trujillo
(210101, 2101, 'Cristóbal Mendoza',  'Trujillo'),
(210201, 2102, 'Juan Ignacio Montilla', 'Valera'),
-- La Guaira
(220101, 2201, 'La Guaira',          'La Guaira'),
(220102, 2201, 'Maiquetía',          'Maiquetía'),
(220103, 2201, 'Catia La Mar',       'Catia La Mar'),
-- Yaracuy
(230101, 2301, 'San Felipe',         'San Felipe'),
(230201, 2302, 'Yaritagua',          'Yaritagua'),
-- Zulia
(240101, 2401, 'Chiquinquirá',       'Maracaibo'),
(240102, 2401, 'Coquivacoa',         'Maracaibo'),
(240201, 2402, 'San Francisco',      'San Francisco'),
(240301, 2403, 'Carmen Herrera',     'Cabimas');
