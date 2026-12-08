# Reporte de Diagnóstico General y Propuesta de Orden Esquemático — Sistema de Información AU

**Proyecto:** AU Corporation — Sistema Nacional de Inmunización, Certificación de Salud, Inventario Biológico y Logística Asistida por Demanda  
**Fecha del Diagnóstico:** 2026-12-07  
**Alcance:** Análisis integral de arquitectura, código fuente (`server/`), vistas (`client/`), base de datos (`database/`) y configuración raíz, **sin modificar el contenido original de los archivos auditados**.

---

## 1. Resumen Ejecutivo del Diagnóstico

El proyecto **AU Corporation** presenta una base conceptual y de dominio muy sólida: cuenta con un esquema relacional normalizado en **3FN** (`database/schema.sql`, 25 tablas, 2 vistas analíticas y 5 triggers de reglas de negocio), una capa de servidor en **TypeScript estricto** bajo patrón MVC (`server/models/` y `server/controllers/`), y un conjunto de **15 vistas HTML** organizadas por rol en `client/src/pages/`.

Sin embargo, el diagnóstico técnico identificó **brechas arquitectónicas, inconsistencias de configuración y oportunidades claras de ordenamiento esquemático** que impactan la mantenibilidad, la seguridad y el despliegue reproducible en producción.

### Semáforo General por Dimensión

| Dimensión Evaluada | Estado | Observación Principal |
| :--- | :---: | :--- |
| **Modelo Relacional (`database/`)** | Óptimo | 25 tablas en 3FN, 5 triggers de compuerta (`SQLSTATE 45000`) y 2 vistas analíticas bien estructuradas. |
| **Tipado TypeScript (`server/`)** | Óptimo | `tsc --noEmit` compila con `0` errores bajo modo estricto (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`). |
| **Dependencias y Scripts (`package.json`)** | Crítico | `mysql2` existe en `node_modules/` pero **no está declarado en `dependencies`**; el script `typecheck` documentado en `README.md` no existe. |
| **Seguridad y Capa Middleware (`server/index.ts`)** | Crítico | `req.user` nunca se hidrata en el servidor; no hay middleware de autenticación/RBAC ni de verificación del puente de BD. |
| **Modularidad del Enrutador (`server/index.ts`)** | Medio | Monolito de 265 líneas que mezcla DI, CORS, parseo JSON, 23 rutas con regex, manejo de errores y arranque HTTP. |
| **Integración Cliente-Servidor (`client/`)** | Crítico | Las 15 vistas HTML operan con scripts inline y datos simulados; ninguna realiza peticiones `fetch()` a los endpoints `/api/*`. |
| **Orden y Convenciones de Archivos (`client/`)** | Medio | Nombres heterogéneos (`health-center_2.html`, `health-center-gente.html`, `create_health-center.html`) y CSS/JS incrustados inline. |

---

## 2. Hallazgos Técnicos Detallados

### 2.1 Hallazgos Críticos

1. **Dependencia fantasma de `mysql2` en `package.json`**
   - **Evidencia:** `server/config/database.ts` y los 6 modelos importan `mysql2/promise`, pero `package.json` tiene `"dependencies": {}`.
   - **Impacto:** Al clonar el repositorio y ejecutar `npm install` en otro equipo o servidor, la compilación y ejecución fallarán inmediatamente por módulo faltante.
2. **Incompatibilidad latente de módulos (`NodeNext` vs `require.main === module`)**
   - **Evidencia:** `tsconfig.json` define `"module": "NodeNext"` y `server/index.ts` usa importaciones con extensión `.js` junto con `if (require.main === module)` (propio de CommonJS). Actualmente compila como CJS porque `package.json` omite `"type": "module"`, pero la mezcla de convenciones puede provocar fallos al migrar a ESM puro o al ejecutar herramientas modernas.
3. **Ausencia de hidratación de identidad (`req.user`) y validación RBAC transversal**
   - **Evidencia:** En `server/index.ts` (`buildReq`, líneas 98–106), el objeto `IHttpRequest` nunca asigna la propiedad `user`. Como consecuencia, validaciones como `if (req.user && req.user.codigoRol !== 'MASTER')` en `MasterGovernanceController.ts` y `MppsRequestController.ts` **nunca se activan** cuando `req.user` es `undefined`.
4. **Ausencia de verificación de salud del puente de Base de Datos**
   - **Evidencia:** `server/config/database.ts` crea el `Pool` de forma perezosa sin ejecutar un `ping()` inicial ni exponer un middleware/endpoint de diagnóstico (`/api/health/db`). Si MySQL está detenido o mal configurado, el servidor arranca aparentemente sano y falla con HTTP `500` solo al recibir peticiones.
5. **Desacoplamiento total entre el Frontend (`client/`) y la API (`server/`)**
   - **Evidencia:** Búsqueda en `client/**/*.html` confirma `0` llamadas `fetch()` hacia `/api/*`. Por ejemplo, `client/src/pages/auth/login.html` redirige directamente según el botón de rol seleccionado sin autenticar contra `POST /api/auth/login`.

### 2.2 Hallazgos de Severidad Media

1. **Concentración de responsabilidades en `server/index.ts`**
   - Un solo archivo concentra: composición de dependencias (6 modelos + 6 controladores), adaptador HTTP, parseo del cuerpo JSON sin límite de bytes, cabeceras CORS permisivas (`*`), 23 bloques `if`/regex de enrutamiento y captura genérica de errores.
2. **Manejo de errores duplicado en controladores y sin mapeo de errores MySQL**
   - Los 6 controladores repiten bloques `try/catch` devolviendo mensajes crudos `(error as Error).message`. No se distinguen errores de reglas de negocio en triggers (`SQLSTATE 45000`), claves duplicadas (`ER_DUP_ENTRY`) o caída de conexión (`ECONNREFUSED`).
3. **Script `typecheck` documentado pero inexistente**
   - `README.md` (línea 137) indica ejecutar `npm run typecheck`, pero `package.json` solo define `build` y `start`.
4. **Seguridad de contraseñas en `AuthController.ts` y `SubregionInventoryController.ts`**
   - Se utiliza SHA-256 sin sal (`crypto.createHash('sha256')`) e incluso comparación directa en texto plano (`usuario.password_hash === password`). Se recomienda migrar a `scrypt` (nativo en `node:crypto`) o `argon2`/`bcrypt` con sal aleatoria.
5. **Inconsistencias de nomenclatura y estilos/scripts inline en `client/`**
   - Mezcla de estilos de nombres: `health-center_home.html`, `health-center_2.html`, `health-center-gente.html`, `create_health-center.html`, `recu-pass.html`, `vac-card.html`.
   - Archivos extensos con lógica JS y CSS incrustados en el HTML (`inventory.html` ~33 KB, `distribution-analytics.html` ~29 KB, `mpps-requests.html` ~27 KB), lo que dificulta reutilizar lógica y pruebas.
6. **Duplicidad aparente de punto de entrada HTML**
   - Existen `index.html` en la raíz (portal completo de 161 líneas) y `client/index.html` (redirección de 462 bytes). Conviene documentar claramente cuál es el punto de entrada servido en producción.

---

## 3. Propuesta de Orden Esquemático (Sin Modificar Archivos Originales)

Con el objetivo de escalar el sistema de manera limpia y predecible, se propone la siguiente organización esquemática por capas y dominios. **Ningún archivo original ha sido movido ni alterado**; esta matriz sirve como hoja de ruta aprobable para una refactorización controlada.

### 3.1 Estructura Esquemática Recomendada

```text
AU/
├── docs/                                       # [NUEVO] Documentación técnica y reportes de arquitectura
│   ├── REPORTE_DIAGNOSTICO_Y_ORDEN_ESQUEMATICO.md
│   └── REPORTE_MIDDLEWARES.md
├── database/
│   ├── README.md
│   ├── schema.sql                              # DDL maestro (estructura)
│   └── seeds/                                  # [PROPUESTO] Datos iniciales de prueba / catálogos PAI separados del DDL
├── client/
│   ├── public/                                 # Activos estáticos (logos, banners)
│   └── src/
│       ├── assets/
│       │   └── styles/                         # [PROPUESTO] Modularizar styles.css (base, layout, components, portal)
│       ├── services/                           # [PROPUESTO] Cliente HTTP centralizado (apiClient.js) para consumir /api/*
│       ├── scripts/                            # [PROPUESTO] Extraer JS inline de las páginas por dominio
│       └── pages/
│           ├── auth/                           # login.html, password-recovery.html
│           ├── citizen/                        # vaccination-card.html (actual vac-card.html)
│           ├── master/                         # national-dashboard.html, mpps-approvals.html, settings.html
│           ├── subregion/                      # staff-audit.html, register-staff.html, mpps-requests.html, inventory.html, distribution-analytics.html
│           └── health-center/                  # home.html, register-patient.html, vaccination-record.html, health-certificate.html, local-inventory.html
└── server/
    ├── index.ts                                # Arranque HTTP limpio (bootstrap)
    ├── config/
    │   ├── database.ts                         # Pool MySQL
    │   └── env.ts                              # [PROPUESTO] Validación centralizada de variables de entorno
    ├── middlewares/                            # [IMPLEMENTADO EN PASO 2] Capa descentralizada de Middlewares
    │   ├── index.ts
    │   ├── types.ts
    │   ├── databaseConnectionMiddleware.ts
    │   ├── corsAndSecurityHeadersMiddleware.ts
    │   ├── requestParserMiddleware.ts
    │   ├── authRbacMiddleware.ts
    │   ├── auditLoggerMiddleware.ts
    │   └── errorHandlerMiddleware.ts
    ├── routes/                                 # [PROPUESTO] Enrutadores modulares por dominio (auth, master, subregion, healthCenter, health)
    ├── controllers/                            # Controladores de reglas de negocio (existentes)
    ├── models/                                 # Modelos SQL transaccionales (existentes)
    └── types/
        └── http.ts                             # Contratos HTTP y RBAC (existentes)
```

### 3.2 Tabla de Cambios Propuestos (Plan de Refactorización Futura)

| Área | Archivo(s) Actual(es) | Cambio Propuesto | Beneficio Esperado | Prioridad |
| :--- | :--- | :--- | :--- | :---: |
| **Dependencias** | `package.json` | Agregar `"mysql2"` en `dependencies` y `"typecheck": "tsc --noEmit"` en `scripts`. | Despliegue reproducible (`npm install`) y alineación con `README.md`. | Alta |
| **Configuración** | `server/config/database.ts` | Crear `server/config/env.ts` y archivo `.env.example` con variables `DB_*`, `PORT`, `AUTH_SECRET`. | Seguridad de credenciales y validación temprana al arrancar. | Alta |
| **Enrutamiento** | `server/index.ts` | Extraer los 6 grupos de rutas hacia `server/routes/*.routes.ts` e inyectar el pipeline de `server/middlewares/`. | Reduce `index.ts` de ~265 líneas a <60 líneas y activa RBAC/BD/errores reales. | Alta |
| **Seguridad Auth** | `AuthController.ts`, `SubregionInventoryController.ts` | Reemplazar SHA-256 sin sal y comparación en texto plano por `crypto.scrypt` con sal y emitir tokens firmados consumibles por `authRbacMiddleware`. | Protección real contra compromisos de base de datos y suplantación de rol. | Alta |
| **Integración UI** | `client/src/pages/**/*.html` | Crear `client/src/services/apiClient.js` y conectar formularios y tablas a los endpoints `/api/*`. | Conecta las vistas con la persistencia real en MySQL. | Alta |
| **Nomenclatura UI** | `health-center_2.html`, `health-center-gente.html`, `health-center_home.html`, `create_health-center.html`, `recu-pass.html` | Unificar a `kebab-case` semántico (ej. `register-patient.html`, `health-certificate.html`, `home.html`, `register-staff.html`, `password-recovery.html`) actualizando enlaces internos. | Claridad inmediata para desarrolladores y mantenimiento sin ambigüedad. | Media |
| **Separación JS/CSS** | `inventory.html`, `distribution-analytics.html`, `mpps-requests.html`, `index.html` | Mover `<script>` y `<style>` inline a `client/src/scripts/` y `client/src/assets/styles/`. | Reutilización de código, caché de navegador y cumplimiento de CSP. | Media |
| **Orden interno en archivos TS** | `server/controllers/*.ts` y `server/models/*.ts` | Estandarizar el orden interno en todos los archivos: (1) Imports externos, (2) Imports internos, (3) Tipos/Interfaces, (4) Constantes, (5) Clase (propiedades -> constructor -> métodos públicos -> auxiliares privados). | Lectura uniforme en todo el backend. | Baja |

---

## 4. Conclusión

El núcleo de dominio del **Sistema de Información AU** (especialmente su base de datos 3FN con triggers de reglas Macro/Micro y sus controladores tipados) es robusto. Aplicando la descentralización de la capa de **Middlewares** (detallada en `docs/REPORTE_MIDDLEWARES.md`) y ejecutando de forma gradual la tabla de cambios propuestos de la Sección 3.2, el proyecto quedará listo para operar en un entorno institucional seguro, auditable y mantenible.
