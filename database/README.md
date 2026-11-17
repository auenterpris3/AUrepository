# Base de Datos de AU Corporation

Este directorio contiene la arquitectura, el esquema relacional en SQL ([schema.sql](schema.sql)) y la documentación del modelo de datos para el sistema de **Inmunización, Abastecimiento Macro/Micro, Certificación de Salud y Auditoría Epidemiológica** de AU Corporation (`au_corporation_db`).

---

## 1. Diagrama de Entidad - Relación (ERD)

```mermaid
erDiagram
    ESTADOS_SUBREGIONES ||--o{ MUNICIPIOS : "contiene"
    ESTADOS_SUBREGIONES ||--o{ CENTROS_SALUD : "supervisa"
    ESTADOS_SUBREGIONES ||--o{ PERSONAL_SALUD : "adscribe_subregion"
    ESTADOS_SUBREGIONES ||--o{ INVENTARIO_SUBREGION : "almacena"
    ESTADOS_SUBREGIONES ||--o{ SOLICITUDES_REABASTECIMIENTO_MPPS : "emite_escrito_macro"
    ESTADOS_SUBREGIONES ||--o{ PETICIONES_BIOLOGICOS_CENTRO : "evalua_micro"
    ESTADOS_SUBREGIONES ||--o{ DISTRIBUCIONES_SUBREGION_CENTRO : "despacha"

    MUNICIPIOS ||--o{ PARROQUIAS : "contiene"
    PARROQUIAS ||--o{ ESTADISTICAS_DEMOGRAFICAS : "registra_demografia"
    PARROQUIAS ||--o{ CENTROS_SALUD : "localiza"
    PARROQUIAS ||--o{ PACIENTES : "reside"

    CENTROS_SALUD ||--o{ PERSONAL_SALUD : "adscribe_centro"
    CENTROS_SALUD ||--o{ INVENTARIO_CENTRO_SALUD : "mantiene_stock"
    CENTROS_SALUD ||--o{ DOSIS_APLICADAS : "aplica_en"
    CENTROS_SALUD ||--o{ PETICIONES_BIOLOGICOS_CENTRO : "solicita_micro"
    CENTROS_SALUD ||--o{ DISTRIBUCIONES_SUBREGION_CENTRO : "recibe"
    CENTROS_SALUD ||--o{ CERTIFICADOS_SALUD : "emite"

    ROLES ||--o{ USUARIOS : "otorga_privilegios"
    PERSONAL_SALUD ||--o| USUARIOS : "posee_cuenta"
    USUARIOS ||--o{ AUDITORIA_SEGURIDAD : "registra_evento"
    USUARIOS ||--o{ SOLICITUDES_REABASTECIMIENTO_MPPS : "firma_emision"
    USUARIOS ||--o{ PETICIONES_BIOLOGICOS_CENTRO : "radica"
    USUARIOS ||--o{ ANALISIS_FACTIBILIDAD_DEMOGRAFICA : "dictamina"
    USUARIOS ||--o{ MOVIMIENTOS_INVENTARIO : "ejecuta"

    PERSONAL_SALUD ||--o{ DOSIS_APLICADAS : "administra"
    PERSONAL_SALUD ||--o{ CERTIFICADOS_SALUD : "firma_medico"

    PACIENTES ||--o{ DOSIS_APLICADAS : "recibe"
    PACIENTES ||--o{ CERTIFICADOS_SALUD : "solicita"

    VACUNAS ||--o{ LOTES_VACUNAS : "produce"
    VACUNAS ||--o{ DOSIS_APLICADAS : "especifica"
    VACUNAS ||--o{ DETALLE_SOLICITUD_MPPS : "solicita_macro"
    VACUNAS ||--o{ DETALLE_PETICION_CENTRO : "solicita_micro"

    LOTES_VACUNAS ||--o{ INVENTARIO_SUBREGION : "existe_en_subregion"
    LOTES_VACUNAS ||--o{ INVENTARIO_CENTRO_SALUD : "existe_en_centro"
    LOTES_VACUNAS ||--o{ DETALLE_DISTRIBUCION_CENTRO : "despachado_en"
    LOTES_VACUNAS ||--o{ MOVIMIENTOS_INVENTARIO : "registra_kardex"
    INVENTARIO_CENTRO_SALUD ||--o{ DOSIS_APLICADAS : "suministra_dosis"

    SOLICITUDES_REABASTECIMIENTO_MPPS ||--o{ DETALLE_SOLICITUD_MPPS : "detalla"
    SOLICITUDES_REABASTECIMIENTO_MPPS ||--o{ PETICIONES_BIOLOGICOS_CENTRO : "respalda_consolidado"

    PETICIONES_BIOLOGICOS_CENTRO ||--o{ DETALLE_PETICION_CENTRO : "detalla"
    PETICIONES_BIOLOGICOS_CENTRO ||--o| ANALISIS_FACTIBILIDAD_DEMOGRAFICA : "evaluada_por"
    ESTADISTICAS_DEMOGRAFICAS ||--o{ ANALISIS_FACTIBILIDAD_DEMOGRAFICA : "sustenta"
    PETICIONES_BIOLOGICOS_CENTRO ||--o{ DISTRIBUCIONES_SUBREGION_CENTRO : "origina"
    ANALISIS_FACTIBILIDAD_DEMOGRAFICA ||--o{ DISTRIBUCIONES_SUBREGION_CENTRO : "habilita"
    DISTRIBUCIONES_SUBREGION_CENTRO ||--o{ DETALLE_DISTRIBUCION_CENTRO : "contiene_lotes"

    CERTIFICADOS_SALUD ||--o{ EXAMENES_CERTIFICADO : "contiene_pruebas"
```

---

## 2. Reglas de Negocio Integradas (Macro y Micro)

### A lo Macro (Subregión $\rightarrow$ MPPS)
- Cuando una Subregión requiere reabastecimiento de biológicos, genera un registro en `solicitudes_reabastecimiento_mpps` + `detalle_solicitud_mpps` con número de oficio (`numero_oficio`), justificación técnica y soporte del escrito/reporte formal (`documento_escrito_url`) dirigido al **MPPS (Ente Maestro)**.
- Al recibir los lotes del MPPS, las existencias ingresan al almacén subregional (`inventario_subregion`) y quedan auditadas en `movimientos_inventario` (`INGRESO_MPPS`).

### A lo Micro (Subregión $\leftrightarrow$ Centros de Salud)
- Cada Subregión controla sus existencias internas por lote en `inventario_subregion` (disponible, reservado, umbral mínimo de alerta y ubicación de cámara fría) y su trazabilidad en `movimientos_inventario`.
- Los Centros de Salud emiten peticiones digitales dentro del flujo de AU (`peticiones_biologicos_centro` + `detalle_peticion_centro`) dirigidas a su Subregión competente (validado por el trigger `trg_peticion_validar_jurisdiccion`).
- **Compuerta obligatoria ("si y solo si")**: antes de que una petición sea recibida o aprobada por la Subregión, debe existir un registro en `analisis_factibilidad_demografica` vinculado a las `estadisticas_demograficas` de la parroquia exacta del centro solicitante (`trg_analisis_validar_territorio`) con `es_factible = TRUE` (`trg_peticion_validar_factibilidad_recepcion`).
- Si la petición es factible demográficamente pero la Subregión no posee existencias suficientes, el análisis marca `requiere_reabastecimiento_macro = TRUE` y la petición puede vincularse a una solicitud Macro (`id_solicitud_mpps`) hacia el MPPS.
- Las distribuciones (`distribuciones_subregion_centro` + `detalle_distribucion_centro`) solo pueden ejecutarse con análisis factible (`trg_distribucion_validar_factibilidad`) y stock subregional vigente y suficiente (`trg_detalle_distribucion_validar_stock`).

---

## 3. Resumen de las 25 Tablas y 6 Módulos

El modelo está normalizado en **Tercera Forma Normal (3FN)**:

| Módulo | Tabla | Descripción |
| :--- | :--- | :--- |
| **M1: Territorial y Demografía** | `estados_subregiones` | Jurisdicciones sanitarias y estados. |
| | `municipios` | Municipios pertenecientes a cada subregión. |
| | `parroquias` | Parroquias y ciudades de localización. |
| | `estadisticas_demograficas` | Población total, grupos etarios, meta de vacunación y cobertura por parroquia/año. |
| | `centros_salud` | Hospitales, CDI, ambulatorios y clínicas populares (con parroquia obligatoria y capacidad de cadena de frío). |
| **M2: Accesos y Auditoría** | `roles` | Catálogo de roles RBAC (`MASTER`, `SUBREGION`, `COORDINADOR_CS`, etc.). |
| | `personal_salud` | Personal sanitario adscrito a `NACIONAL_MPPS`, `SUBREGION` o `CENTRO_SALUD`. |
| | `usuarios` | Cuentas de login con hashes de contraseñas. |
| | `auditoria_seguridad` | Bitácora de seguridad forense (código, IP, usuario, acción). |
| **M3: Pacientes** | `pacientes` | Registro demográfico de pacientes (cédula, sangre, tutor). |
| **M4: Biológicos e Inventarios** | `vacunas` | Catálogo nacional de vacunas y cohorte etaria objetivo. |
| | `lotes_vacunas` | Maestro de lotes biológicos normalizado (fabricante, vencimiento, cadena de frío). |
| | `inventario_subregion` | Existencias de biológicos dentro de las instalaciones de cada Subregión. |
| | `inventario_centro_salud` | Existencias de lotes biológicos en cada Centro de Salud. |
| | `dosis_aplicadas` | Registro de inyecciones aplicadas, enlazado al inventario real del centro. |
| **M5: Abastecimiento Macro y Micro** | `solicitudes_reabastecimiento_mpps` | Cabecera de reportes/escritos formales de Subregión hacia el MPPS. |
| | `detalle_solicitud_mpps` | Cantidades solicitadas, aprobadas y recibidas por biológico (Macro). |
| | `peticiones_biologicos_centro` | Peticiones digitales internas en AU de Centros de Salud a su Subregión. |
| | `detalle_peticion_centro` | Cantidades solicitadas, tope factible y aprobadas por vacuna (Micro). |
| | `analisis_factibilidad_demografica` | Dictamen previo obligatorio basado en demografía territorial (`es_factible`). |
| | `distribuciones_subregion_centro` | Órdenes de despacho desde almacén subregional hacia Centros de Salud. |
| | `detalle_distribucion_centro` | Lotes específicos, cantidades y temperatura de transporte en la distribución. |
| | `movimientos_inventario` | Kardex auditable de ingresos MPPS, despachos, aplicaciones, mermas y ajustes. |
| **M6: Certificados Médicos** | `certificados_salud` | Certificados de aptitud física/ocupacional expedidos. |
| | `examenes_certificado` | Pruebas de laboratorio adjuntas (hematología, VDRL/VIH, heces, etc.). |

### Vistas Analíticas y Triggers Incluidos
- **Vistas**: `vw_existencias_subregion` (control de existencias y alertas Macro) y `vw_analisis_territorial_distribucion` (cruce de demografía, cobertura y stock por centro para decidir dónde distribuir).
- **Triggers**: `trg_peticion_validar_jurisdiccion`, `trg_analisis_validar_territorio`, `trg_peticion_validar_factibilidad_recepcion`, `trg_distribucion_validar_factibilidad`, `trg_detalle_distribucion_validar_stock`.

---

## 4. Instrucciones de Ejecución

Para inicializar la base de datos en un servidor MySQL 8.0+ o MariaDB 10.5+:

```bash
# Opción 1: Desde la terminal con el cliente mysql
mysql -u tu_usuario -p < database/schema.sql

# Opción 2: Dentro de la consola interactiva de MySQL
SOURCE /ruta/hacia/database/schema.sql;
```

Para motores basados en PostgreSQL, los tipos `AUTO_INCREMENT` y `ENUM` pueden adaptarse mediante `GENERATED ALWAYS AS IDENTITY` y `CREATE TYPE`, y los triggers mediante funciones `PL/pgSQL` con `RAISE EXCEPTION`.
