# Reporte Técnico de Descentralización de Middlewares — Sistema de Información AU

**Directorio Descentralizado:** `server/middlewares/`  
**Fecha:** 2026-12-07  
**Compatibilidad:** TypeScript estricto (`tsconfig.json` / `NodeNext`), contrato `IHttpRequest` / `IHttpResponse` y pool MySQL (`mysql2/promise`).

---

## 1. Propósito de la Descentralización

A partir del diagnóstico general documentado en `docs/REPORTE_DIAGNOSTICO_Y_ORDEN_ESQUEMATICO.md`, se evidenció que `server/index.ts` concentraba responsabilidades transversales (CORS, parseo JSON, manejo de errores) mientras carecía de capas críticas para un sistema de salud pública: **verificación del puente con la base de datos**, **hidratación de identidad y control RBAC**, **aislamiento jurisdiccional** y **trazabilidad forense**.

Para resolver estas brechas **sin alterar los archivos originales del proyecto**, se creó la carpeta descentralizada `server/middlewares/`, implementando una cadena de responsabilidad (*Chain of Responsibility*) modular, tipada y lista para inyectarse en el enrutador HTTP.

---

## 2. Arquitectura del Pipeline de Ejecución

```mermaid
flowchart LR
    REQ["Petición HTTP Entrante"] --> M1["1. errorHandlerMiddleware<br/>(Captura global HTTP/MySQL)"]
    M1 --> M2["2. auditLoggerMiddleware<br/>(Request-ID + Latencia + Bitácora)"]
    M2 --> M3["3. corsAndSecurityHeadersMiddleware<br/>(CORS + Cabeceras clínicas)"]
    M3 --> M4["4. requestParserMiddleware<br/>(JSON + Límite 1 MB + Sanitización)"]
    M4 --> M5["5. databaseConnectionMiddleware<br/>(Ping Pool MySQL + Salud BD)"]
    M5 --> M6["6. authRbacMiddleware<br/>(Bearer HMAC + RBAC + Jurisdicción)"]
    M6 --> CTRL["Controladores MVC<br/>(server/controllers/*)"]
    CTRL --> RES["Respuesta JSON Uniforme"]
```

---

## 3. Inventario y Descripción Detallada de los Middlewares

| # | Archivo en `server/middlewares/` | Función / Exportaciones Clave | Responsabilidad Principal |
| :-: | :--- | :--- | :--- |
| 0 | `types.ts` | `IMiddlewareRequest`, `MiddlewareFn`, `executeMiddlewarePipeline` | Define el contrato extendido de petición (`requestId`, `dbHealth`, `startedAtMs`) y el motor secuencial de ejecución del pipeline. |
| 1 | `databaseConnectionMiddleware.ts` | `createDatabaseConnectionMiddleware`, `verificarPuenteBaseDatos`, `databaseHealthCheckHandler` | Verifica activamente el puente entre el proyecto y `au_corporation_db` (ping al pool MySQL con caché TTL de 15 s), mide latencia, valida el conteo de tablas 3FN y responde `HTTP 503` si MySQL no está disponible. |
| 2 | `corsAndSecurityHeadersMiddleware.ts` | `createCorsAndSecurityHeadersMiddleware` | Descentraliza el preflight `OPTIONS` y aplica cabeceras de endurecimiento (`X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Cache-Control: no-store`) para proteger datos clínicos. |
| 3 | `requestParserMiddleware.ts` | `createRequestParserMiddleware` | Lee y valida cuerpos JSON con límite configurable (`1 MB` por defecto), sanitiza espacios sobrantes recursivamente y devuelve `HTTP 400` ante JSON inválido o `HTTP 413` ante exceso de tamaño. |
| 4 | `authRbacMiddleware.ts` | `firmarTokenSesion`, `verificarTokenSesion`, `createAuthMiddleware`, `requireRoles`, `requireJurisdictionScope` | Resuelve la brecha de `req.user`: valida tokens Bearer firmados con HMAC-SHA256 (`node:crypto`), aplica control de roles (`MASTER`, `SUBREGION`, roles de Centro) y bloquea accesos cruzados entre subregiones o centros ajenos. |
| 5 | `auditLoggerMiddleware.ts` | `createAuditLoggerMiddleware` | Genera un `X-Request-Id` trazable por cada solicitud, registra método, ruta, rol, IP y tiempo de respuesta, y permite persistir mutaciones (`POST`/`PATCH`/`DELETE`) en `auditoria_seguridad`. |
| 6 | `errorHandlerMiddleware.ts` | `createErrorHandlerMiddleware`, `mapearErrorSistema` | Traduce excepciones técnicas y códigos de MySQL (`SQLSTATE 45000` de triggers -> `422`, `ER_DUP_ENTRY` -> `409`, `ER_NO_REFERENCED_ROW_2` -> `400`, caídas de conexión -> `503`) a respuestas JSON uniformes sin exponer trazas en producción. |
| 7 | `index.ts` | Re-exportación unificada (Barrel) | Punto único de importación para consumir todos los middlewares desde `server/index.ts` o futuros enrutadores en `server/routes/`. |

---

## 4. Descripción Operativa por Middleware

### 4.1 Middleware de Conexión a la Base de Datos (`databaseConnectionMiddleware.ts`)
- **Problema que resuelve:** Anteriormente el pool de `server/config/database.ts` nunca era probado antes de despachar controladores, generando errores genéricos `500` cuando MySQL estaba caído o mal configurado.
- **Funcionamiento:**
  - `verificarPuenteBaseDatos(pool, verificarEsquema)`: solicita una conexión del pool, ejecuta `connection.ping()`, libera la conexión en bloque `finally` y, si se solicita, consulta `information_schema.tables` para comprobar que existan las **25 tablas base** de `au_corporation_db`.
  - `createDatabaseConnectionMiddleware()`: guarda en caché el último ping exitoso por 15 segundos (`cacheTtlMs`) para no penalizar el rendimiento, inyecta `req.dbHealth` y detiene la cadena con `HTTP 503` si el puente falla.
  - `databaseHealthCheckHandler()`: controlador listo para exponerse en `GET /api/health/db` y permitir verificación directa por administradores o herramientas de monitoreo.

### 4.2 Middleware de CORS y Seguridad HTTP (`corsAndSecurityHeadersMiddleware.ts`)
- **Problema que resuelve:** `server/index.ts` respondía `Access-Control-Allow-Origin: *` de forma rígida sin cabeceras de seguridad del navegador.
- **Funcionamiento:** Permite restringir orígenes por lista blanca en producción, gestiona `OPTIONS` con `204 No Content` e inyecta `Cache-Control: no-store` para evitar que datos de vacunación o certificados queden cacheados en equipos compartidos.

### 4.3 Middleware de Parseo y Sanitización de Solicitudes (`requestParserMiddleware.ts`)
- **Problema que resuelve:** `leerJsonBody()` en `server/index.ts` no limitaba el tamaño del payload ni capturaba errores de sintaxis JSON con `400 Bad Request`.
- **Funcionamiento:** Valida tamaño acumulado en bytes (`413 Payload Too Large`), verifica que el JSON sea un objeto válido (`400 Bad Request`) y limpia espacios en blanco innecesarios de forma recursiva.

### 4.4 Middleware de Autenticación y RBAC Jurisdiccional (`authRbacMiddleware.ts`)
- **Problema que resuelve:** `req.user` nunca se poblaba, dejando inoperantes los guardias de rol en `MasterGovernanceController` y `MppsRequestController`.
- **Funcionamiento:**
  - Autentica mediante `Authorization: Bearer <token>` firmado con HMAC-SHA256 y comparación en tiempo constante (`crypto.timingSafeEqual`).
  - `requireRoles(...)` exige correspondencia exacta con los 6 códigos RBAC de la tabla `roles`.
  - `requireJurisdictionScope('idSubregion' | 'idCentroSalud')` impide que una Subregión o Centro de Salud manipule inventarios o peticiones de otra jurisdicción (exceptuando a `MASTER`).

### 4.5 Middleware de Trazabilidad y Auditoría (`auditLoggerMiddleware.ts`)
- **Problema que resuelve:** No existía correlación de peticiones (`Request-ID`) ni medición de tiempos por endpoint.
- **Funcionamiento:** Propaga o genera `X-Request-Id`, registra métricas estructuradas en consola y ofrece persistencia opcional en la tabla `auditoria_seguridad` para operaciones de escritura.

### 4.6 Middleware Centralizado de Errores (`errorHandlerMiddleware.ts`)
- **Problema que resuelve:** Duplicación de bloques `try/catch` en controladores y exposición de mensajes internos de MySQL.
- **Funcionamiento:** Estandariza la traducción de los 5 triggers de negocio (`SQLSTATE '45000'` $\rightarrow$ `422 Unprocessable Entity`), conflictos de unicidad (`409 Conflict`), integridad referencial (`400 Bad Request`) y fallos del puente MySQL (`503 Service Unavailable`).

---

## 5. Matriz Sugerida de Aplicación por Grupo de Rutas

| Grupo de Rutas | Middlewares Globales | Middlewares de Ruta |
| :--- | :--- | :--- |
| `GET /api/health/db` | Error, Audit, CORS | `databaseHealthCheckHandler` (público o red interna) |
| `POST /api/auth/*` | Error, Audit, CORS, Parser, DB | Ninguno (público) |
| `GET /api/ciudadano/tarjeta/:cedula` | Error, Audit, CORS, DB | Ninguno (Portal Público Ciudadano) |
| `/api/master/*` | Error, Audit, CORS, Parser, DB | `createAuthMiddleware()`, `requireRoles('MASTER')` |
| `/api/subregion/*` | Error, Audit, CORS, Parser, DB | `createAuthMiddleware()`, `requireRoles('SUBREGION', 'MASTER')`, `requireJurisdictionScope('idSubregion')` |
| `/api/centro-salud/*` | Error, Audit, CORS, Parser, DB | `createAuthMiddleware()`, `requireRoles('COORDINADOR_CS', 'OPERADOR_VAC', 'REGISTRADOR', 'MEDICO_EXAMINADOR', 'MASTER')`, `requireJurisdictionScope('idCentroSalud')` |
