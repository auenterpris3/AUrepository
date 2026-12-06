# AU Corporation — Sistema Nacional de Inmunización, Certificación e Inventario Biológico

Plataforma integral desarrollada bajo arquitectura **MVC (Modelo – Vista – Controlador)** con **TypeScript**, **MySQL 8.0+ (3FN)** e interfaz web institucional adaptable para gestionar el Programa Ampliado de Inmunizaciones (PAI), la cadena de frío nacional/subregional/local y la certificación médica ocupacional.

---

## 1. Estructura Limpia del Proyecto

```text
AU/
├── index.html                                  # Portal Central de Acceso a los 5 módulos
├── MANUAL_USUARIO.md                           # Manual operativo completo por rol y pantalla
├── README.md                                   # Documentación técnica MVC, endpoints y despliegue
├── package.json                                # Dependencias y scripts (typecheck, build, start)
├── tsconfig.json                               # Configuración estricta de TypeScript 7 (NodeNext)
├── client/
│   ├── index.html                              # Redirección de entrada del cliente
│   ├── public/                                 # Identidad gráfica oficial de AU Corporation
│   └── src/
│       ├── assets/styles.css                   # Hoja de estilos unificada (paleta AU Corporation)
│       └── pages/
│           ├── vac-card.html                   # Portal Público Ciudadano (Consulta por cédula)
│           ├── auth/                           # Autenticación RBAC y recuperación de clave
│           │   ├── login.html
│           │   └── recu-pass.html
│           ├── master/                         # Nivel Nacional: Ente Maestro (MPPS)
│           │   ├── national-dashboard.html
│           │   ├── mpps-approvals.html
│           │   └── settings.html
│           ├── subregion/                      # Nivel Estadal: Subregión Sanitaria
│           │   ├── audit-view.html
│           │   ├── create_health-center.html
│           │   ├── mpps-requests.html          # Regla 1: Oficio Escrito Formal al MPPS
│           │   ├── inventory.html              # Regla 2: Inventario Físico y Kardex Subregional
│           │   └── distribution-analytics.html # Regla 3: Distribución Asistida por Demanda
│           └── health-center/                  # Nivel Local: Centros de Salud Subordinados
│               ├── health-center_home.html
│               ├── health-center_2.html
│               ├── health-center.html
│               ├── center-inventory.html
│               └── health-center-gente.html
├── database/
│   ├── README.md                               # Modelo Entidad-Relación (ERD) y triggers SQL
│   └── schema.sql                              # DDL de 25 tablas, 2 vistas analíticas y 5 triggers
└── server/
    ├── index.ts                                # Punto de entrada HTTP REST e inyección de dependencias
    ├── config/
    │   └── database.ts                         # Pool de conexiones MySQL (mysql2/promise)
    ├── types/
    │   └── http.ts                             # Contratos tipados Request / Response / RBAC
    ├── models/                                 # Capa de Persistencia Transaccional (SQL parametrizado)
    │   ├── UserModel.ts
    │   ├── MppsRequestModel.ts
    │   ├── SubregionInventoryModel.ts
    │   ├── CenterRequestModel.ts
    │   ├── DistributionModel.ts
    │   └── PatientRecordModel.ts
    └── controllers/                            # Capa de Reglas de Negocio y Validación
        ├── AuthController.ts
        ├── MasterGovernanceController.ts
        ├── MppsRequestController.ts
        ├── SubregionInventoryController.ts
        ├── DistributionAnalyticsController.ts
        └── HealthCenterController.ts
```

---

## 2. Matriz de Trazabilidad MVC y Reglas de Negocio

```mermaid
flowchart LR
    V["Vistas Cliente (HTML/CSS/JS)"] <-->|"JSON / REST"| C["Controladores (server/controllers)"]
    C <-->|"Transacciones ACID"| M["Modelos (server/models)"]
    M <-->|"Triggers + Vistas SQL"| DB[("MySQL: au_corporation_db")]
```

| Criterio / Regla de Negocio | Vista(s) en `client/src/pages/` | Controlador en `server/controllers/` | Modelo(s) en `server/models/` |
| :--- | :--- | :--- | :--- |
| **Autenticación RBAC y Bitácora Forense** | `auth/login.html`, `auth/recu-pass.html` | `AuthController.ts` | `UserModel.ts` |
| **Gobernanza Nacional y Dictamen MPPS** | `master/national-dashboard.html`, `master/mpps-approvals.html`, `master/settings.html` | `MasterGovernanceController.ts` | `UserModel.ts`, `MppsRequestModel.ts` |
| **Regla 1: Solicitud Centralizada Escrita al MPPS (Macro)** | `subregion/mpps-requests.html` | `MppsRequestController.ts` | `MppsRequestModel.ts`, `UserModel.ts` |
| **Regla 2: Control, Actualización y Auditoría de Inventario Subregional** | `subregion/inventory.html`, `subregion/audit-view.html`, `subregion/create_health-center.html` | `SubregionInventoryController.ts` | `SubregionInventoryModel.ts`, `UserModel.ts` |
| **Regla 3: Logística de Distribución Asistida por Demanda (Micro)** | `subregion/distribution-analytics.html` | `DistributionAnalyticsController.ts` | `CenterRequestModel.ts`, `DistributionModel.ts`, `SubregionInventoryModel.ts` |
| **Operación Clínica, Stock Local y Portal Ciudadano** | `health-center/*.html`, `vac-card.html` | `HealthCenterController.ts` | `PatientRecordModel.ts`, `CenterRequestModel.ts` |

---

## 3. Detalle de los Controladores Incorporados

1. **`AuthController.ts`**: Verifica credenciales activas, exige correspondencia exacta entre el perfil elegido en pantalla (`centro_salud`, `subregion`, `master`) y el rol RBAC en base de datos, actualiza `ultimo_acceso` y escribe el evento en `auditoria_seguridad`.
2. **`MasterGovernanceController.ts`**: Consolida KPIs nacionales, expone el catálogo PAI y faculta exclusivamente al rol `MASTER` (MPPS) para emitir dictámenes (`APROBADA_TOTAL`, `APROBADA_PARCIAL`, `RECHAZADA`) sobre los oficios escritos subregionales.
3. **`MppsRequestController.ts` *(Regla 1)***: Bloquea cualquier intento de requisición directa desde Centros de Salud hacia el MPPS, exige número de oficio formal (`OF-MPPS-...`), coherencia del período de cobertura, soporte escrito firmado en `.pdf` y volúmenes positivos por biológico.
4. **`SubregionInventoryController.ts` *(Regla 2)***: Valida rangos térmicos de cadena de frío y fechas de vencimiento vigentes al ingresar lotes aprobados por el MPPS (`INGRESO_MPPS`), procesa arqueos de conteo físico (`AJUSTE_INVENTARIO`), bajas por excursión térmica (`MERMA_CADENA_FRIO`), cambios a `CUARENTENA` y adscripción de personal sanitario.
5. **`DistributionAnalyticsController.ts` *(Regla 3)***: Calcula la **densidad demográfica ($\text{hab/km}^2$)** y la **tasa de población objetivo (%)** de cada parroquia, aplica ponderación equitativa (`BALANCEADO`, `TASA_OBJETIVO`, `ALTA_DENSIDAD`) con piso mínimo rural, respeta el cupo de cadena de frío local, prorratea existencias si hay déficit regional (`requiereReabastecimientoMacro = true`), verifica la compuerta obligatoria `"si y solo si"` (`es_factible = TRUE`) y emite órdenes `DIST-2026-...` validando temperatura de traslado (`-25 °C` a `+8 °C`).
6. **`HealthCenterController.ts`**: Gestiona el padrón de pacientes, consulta pública de carnet por cédula, aplicación de dosis con descuento atómico del refrigerador local (`APLICACION_DOSIS`), emisión de certificados médicos ocupacionales, peticiones digitales Micro y recepción física de despachos subregionales (`RECEPCION_EN_CENTRO`).

---

## 4. Endpoints REST Expuestos (`server/index.ts`)

| Método | Ruta | Controlador / Acción |
| :--- | :--- | :--- |
| `POST` | `/api/auth/login` | `AuthController.iniciarSesion` |
| `POST` | `/api/auth/recuperar-clave` | `AuthController.solicitarRecuperacionClave` |
| `GET` | `/api/master/dashboard` | `MasterGovernanceController.obtenerDashboardNacional` |
| `GET` | `/api/master/catalogos` | `MasterGovernanceController.obtenerCatalogosMaestros` |
| `GET` | `/api/master/solicitudes-mpps` | `MasterGovernanceController.listarBandejaOficiosMpps` |
| `PATCH` | `/api/master/solicitudes-mpps/:idSolicitud/dictamen` | `MasterGovernanceController.dictaminarOficioSubregional` |
| `POST` | `/api/subregion/solicitudes-mpps` | `MppsRequestController.emitirOficioEscritoMpps` |
| `GET` | `/api/subregion/:idSubregion/solicitudes-mpps` | `MppsRequestController.listarOficiosPorSubregion` |
| `GET` | `/api/subregion/:idSubregion/inventario` | `SubregionInventoryController.obtenerPanelInventarioSubregional` |
| `POST` | `/api/subregion/inventario/ingreso-mpps` | `SubregionInventoryController.registrarRecepcionLoteMpps` |
| `PATCH` | `/api/subregion/inventario/auditoria` | `SubregionInventoryController.auditarYActualizarExistencias` |
| `GET` | `/api/subregion/:idSubregion/personal` | `SubregionInventoryController.listarPersonalSubregion` |
| `POST` | `/api/subregion/personal` | `SubregionInventoryController.adscribirPersonalSanitario` |
| `GET` | `/api/subregion/:idSubregion/distribucion/matriz` | `DistributionAnalyticsController.calcularMatrizDistribucionPorDemanda` |
| `POST` | `/api/subregion/peticiones/evaluar-factibilidad` | `DistributionAnalyticsController.evaluarFactibilidadPeticionMicro` |
| `POST` | `/api/subregion/distribucion/despachar` | `DistributionAnalyticsController.ejecutarOrdenDespacho` |
| `POST` | `/api/centro-salud/pacientes` | `HealthCenterController.registrarPaciente` |
| `GET` | `/api/ciudadano/tarjeta/:cedula` | `HealthCenterController.consultarEsquemaVacunacion` |
| `POST` | `/api/centro-salud/dosis` | `HealthCenterController.aplicarDosisVacuna` |
| `POST` | `/api/centro-salud/certificados` | `HealthCenterController.emitirCertificadoSalud` |
| `GET` | `/api/centro-salud/:idCentroSalud/inventario` | `HealthCenterController.obtenerInventarioLocal` |
| `POST` | `/api/centro-salud/peticiones` | `HealthCenterController.emitirPeticionDigitalMicro` |
| `POST` | `/api/centro-salud/distribuciones/:idDistribucion/recibir` | `HealthCenterController.confirmarRecepcionDespachoSubregional` |

---

## 5. Instalación, Compilación y Ejecución

```bash
# 1. Inicializar la base de datos MySQL 8.0+
mysql -u root -p < database/schema.sql

# 2. Verificar tipado estricto en TypeScript (sin emitir archivos)
npm run typecheck

# 3. Compilar el servidor TypeScript hacia ./dist
npm run build

# 4. Iniciar la API HTTP (puerto 3000 por defecto)
npm start
```

Para explorar las vistas directamente en el navegador, abra `index.html` desde la raíz del proyecto.
