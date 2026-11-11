# Base de Datos de AU Corporation

Este directorio contiene la arquitectura, el esquema relacional en SQL y la documentación del modelo de datos para el sistema de **Inmunización, Certificación de Salud y Auditoría Epidemiológica** de AU Corporation.

---

## 1. Diagrama de Entidad - Relación (ERD)

```mermaid
erDiagram
    ESTADOS_SUBREGIONES ||--o{ MUNICIPIOS : "contiene"
    ESTADOS_SUBREGIONES ||--o{ CENTROS_SALUD : "supervisa"
    MUNICIPIOS ||--o{ PARROQUIAS : "contiene"
    PARROQUIAS ||--o{ CENTROS_SALUD : "localiza"
    PARROQUIAS ||--o{ PACIENTES : "reside"

    CENTROS_SALUD ||--o{ PERSONAL_SALUD : "adscribe"
    CENTROS_SALUD ||--o{ LOTES_VACUNAS : "almacena"
    CENTROS_SALUD ||--o{ DOSIS_APLICADAS : "aplica_en"
    CENTROS_SALUD ||--o{ CERTIFICADOS_SALUD : "emite"

    ROLES ||--o{ USUARIOS : "otorga_privilegios"
    PERSONAL_SALUD ||--o| USUARIOS : "posee_cuenta"
    USUARIOS ||--o{ AUDITORIA_SEGURIDAD : "registra_evento"

    PERSONAL_SALUD ||--o{ DOSIS_APLICADAS : "administra"
    PERSONAL_SALUD ||--o{ CERTIFICADOS_SALUD : "firma_medico"

    PACIENTES ||--o{ DOSIS_APLICADAS : "recibe"
    PACIENTES ||--o{ CERTIFICADOS_SALUD : "solicita"

    VACUNAS ||--o{ LOTES_VACUNAS : "produce"
    VACUNAS ||--o{ DOSIS_APLICADAS : "especifica"
    LOTES_VACUNAS ||--o{ DOSIS_APLICADAS : "suministra"

    CERTIFICADOS_SALUD ||--o{ EXAMENES_CERTIFICADO : "contiene_pruebas"
```

---

## 2. Resumen de las 14 Tablas y Módulos

El modelo está normalizado en **Tercera Forma Normal (3FN)** y se divide en 5 módulos operativos:

| Módulo | Tabla | Descripción |
| :--- | :--- | :--- |
| **M1: Territorial y Sanitario** | `estados_subregiones` | Jurisdicciones sanitarias y estados. |
| | `municipios` | Municipios pertenecientes a cada subregión. |
| | `parroquias` | Parroquias y ciudades de localización. |
| | `centros_salud` | Hospitales, CDI, ambulatorios y clínicas populares. |
| **M2: Accesos y Auditoría** | `roles` | Catálogo de roles RBAC (`MASTER`, `SUBREGION`, `COORDINADOR_CS`, etc.). |
| | `personal_salud` | Personal sanitario que labora en los centros. |
| | `usuarios` | Cuentas de login con hashes de contraseñas. |
| | `auditoria_seguridad` | Bitácora de seguridad forense (código, IP, usuario, acción). |
| **M3: Pacientes** | `pacientes` | Registro demográfico de pacientes (cédula, sangre, tutor). |
| **M4: Vacunación** | `vacunas` | Catálogo nacional de vacunas (BCG, Polio, Pentavalente, etc.). |
| | `lotes_vacunas` | Control de existencias, vencimiento y fabricante por centro. |
| | `dosis_aplicadas` | Registro de cada inyección aplicada a un paciente. |
| **M5: Certificados Médicos** | `certificados_salud` | Certificados de aptitud física/ocupacional expedidos. |
| | `examenes_certificado` | Pruebas de laboratorio adjuntas (hematología, VDRL/VIH, heces, etc.). |

---

## 3. Instrucciones de Ejecución

Para inicializar la base de datos en un servidor MySQL o MariaDB:

```bash
# Opción 1: Desde la terminal con el cliente mysql
mysql -u tu_usuario -p < database/schema.sql

# Opción 2: Dentro de la consola interactiva de MySQL
SOURCE /ruta/hacia/database/schema.sql;
```

Para motores basados en PostgreSQL, los tipos `AUTO_INCREMENT` y `ENUM` pueden adaptarse respectivamente mediante `SERIAL` / `IDENTITY` y tipos personalizados `CREATE TYPE`.
