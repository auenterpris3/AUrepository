# Manual de Usuario — Sistema de Información AU Corporation

**Plataforma Integrada de Inmunización, Certificación de Salud, Control de Inventario Biológico y Logística Asistida por Demanda**

---

## Tabla de Contenidos

1. [Introducción y Alcance del Sistema](#1-introducción-y-alcance-del-sistema)
2. [Perfiles de Usuario y Niveles de Acceso (RBAC)](#2-perfiles-de-usuario-y-niveles-de-acceso-rbac)
3. [Arquitectura Operativa de Abastecimiento (Reglas de Negocio)](#3-arquitectura-operativa-de-abastecimiento-reglas-de-negocio)
4. [Ingreso al Sistema y Recuperación de Credenciales](#4-ingreso-al-sistema-y-recuperación-de-credenciales)
5. [Guía del Rol: Gobernanza Nacional / Ente Maestro (MPPS)](#5-guía-del-rol-gobernanza-nacional--ente-maestro-mpps)
6. [Guía del Rol: Subregión Sanitaria](#6-guía-del-rol-subregión-sanitaria)
   - [6.1 Gestión de Personal y Centros de Salud](#61-gestión-de-personal-y-centros-de-salud)
   - [6.2 Mecanismo de Solicitud Centralizada al MPPS (Oficio Escrito Formal)](#62-mecanismo-de-solicitud-centralizada-al-mpps-oficio-escrito-formal)
   - [6.3 Control, Actualización y Auditoría de Inventario Subregional](#63-control-actualización-y-auditoría-de-inventario-subregional)
   - [6.4 Logística de Distribución Asistida por Demanda Territorial](#64-logística-de-distribución-asistida-por-demanda-territorial)
7. [Guía del Rol: Centro de Salud](#7-guía-del-rol-centro-de-salud)
   - [7.1 Panel Principal Operativo](#71-panel-principal-operativo)
   - [7.2 Registro de Pacientes / Vacunados](#72-registro-de-pacientes--vacunados)
   - [7.3 Consulta y Aplicación de Esquema de Dosis](#73-consulta-y-aplicación-de-esquema-de-dosis)
   - [7.4 Inventario Local y Peticiones Digitales a la Subregión](#74-inventario-local-y-peticiones-digitales-a-la-subregión)
   - [7.5 Emisión de Certificados de Salud](#75-emisión-de-certificados-de-salud)
8. [Guía del Portal Público Ciudadano](#8-guía-del-portal-público-ciudadano)
9. [Referencia de Estatus, Alertas y Cadena de Frío](#9-referencia-de-estatus-alertas-y-cadena-de-frío)
10. [Integración con Controladores y Endpoints del Servidor (MVC)](#10-integración-con-controladores-y-endpoints-del-servidor-mvc)
11. [Preguntas Frecuentes y Solución de Problemas](#11-preguntas-frecuentes-y-solución-de-problemas)
12. [Verificación del Puente entre el Proyecto y la Base de Datos](#12-verificación-del-puente-entre-el-proyecto-y-la-base-de-datos)
13. [Recomendaciones para el Manejo de Datos dentro del Sistema de Información AU](#13-recomendaciones-para-el-manejo-de-datos-dentro-del-sistema-de-información-au)

---

## 1. Introducción y Alcance del Sistema

El Sistema de Información de **AU Corporation** centraliza la gestión epidemiológica del Programa Ampliado de Inmunizaciones (PAI), la emisión de certificados médicos ocupacionales y la trazabilidad nacional de material biológico bajo cadena de frío.

La plataforma articula tres niveles jerárquicos sanitarios (**Ente Maestro MPPS**, **Subregiones Sanitarias** y **Centros de Salud**) además de un **Portal de Consulta Ciudadana**, garantizando auditoría forense en tiempo real sobre cada lote recibido, almacenado, distribuido y aplicado.

### Requisitos Mínimos de Uso
- **Navegador web actualizado**: Google Chrome 110+, Microsoft Edge 110+, Mozilla Firefox 115+ o Safari 16+.
- **Resolución recomendada**: `1280 x 720 px` o superior (diseño adaptable a pantallas de escritorio y tabletas institucionales).
- **Documentos de soporte**: Lector y generador de archivos `.pdf`, `.jpg` o `.png` para adjuntar oficios formales firmados y exámenes clínicos.

---

## 2. Perfiles de Usuario y Niveles de Acceso (RBAC)

| Rol / Perfil | Nivel Jerárquico | Funciones Principales |
| :--- | :--- | :--- |
| **Gobernanza Nacional (`MASTER` / MPPS)** | Central / Nacional | Monitoreo de macro-estadísticas PAI, auditoría forense nacional, administración de catálogos y aprobación de **Solicitudes Escritas Formales** emitidas por las Subregiones. |
| **Coordinador / Epidemiólogo (`SUBREGION`)** | Estadal / Subregional | Adscripción de personal sanitario, emisión de **Oficios Escritos Formales al MPPS**, control/arqueo/auditoría del almacén subregional (Kardex) y ejecución del **despacho asistido por demanda demográfica** hacia los Centros de Salud. |
| **Personal de Centro (`COORDINADOR_CS`, `OPERADOR_VAC`, `REGISTRADOR`)** | Local / Establecimiento | Registro de pacientes, aplicación de esquemas de vacunación, control de refrigerador local, emisión de peticiones digitales a su Subregión y carga de certificados de salud. |
| **Ciudadano / Paciente** | Público | Consulta rápida de esquema de inmunización por número de cédula y envío de tarjeta digital al correo electrónico. |

---

## 3. Arquitectura Operativa de Abastecimiento (Reglas de Negocio)

El sistema distingue estrictamente dos mecanismos de abastecimiento según el nivel institucional involucrado:

```mermaid
flowchart TD
    subgraph MACRO["1. Mecanismo Macro Centralizado (Escrito Formal)"]
        SR1["Subregión Sanitaria"] -->|"Redacta Oficio Formal + PDF firmado"| MPPS["MPPS / Ente Maestro"]
        MPPS -->|"Evalúa y emite dictamen (Aprobada Total/Parcial)"| SR2["Almacén Subregional"]
    end

    subgraph INV["2. Control y Auditoría Subregional"]
        SR2 -->|"Registra lote, cámara fría y vencimiento"| KDX["Inventario Físico y Kardex Auditable"]
        KDX -->|"Arqueos físicos, ajustes y control de mermas"| KDX
    end

    subgraph MICRO["3. Logística Micro Asistida por Demanda (Digital)"]
        CS1["Centros de Salud Subordinados"] -->|"Petición digital interna"| DEM["Motor Analítico Territorial"]
        KDX -->|"Stock disponible"| DEM
        DEM -->|"Procesa Densidad (hab/km²) + Tasa Objetivo (%)"| DESP["Orden de Despacho Equitativo (DIST)"]
        DESP -->|"Traslado en cadena de frío"| CS2["Refrigerador del Centro de Salud"]
    end
```

1. **Mecanismo de Solicitud Centralizada (Subregión $\rightarrow$ MPPS)**: Exige una **solicitud escrita formal (Oficio numerado, motivado y respaldado en PDF)** donde la Subregión detalla los volúmenes requeridos ante el Ministerio del Poder Popular para la Salud (MPPS).
2. **Control de Inventario y Existencias Subregionales**: Toda remesa aprobada por el MPPS se incorpora físicamente por lote en la cámara fría subregional, permitiendo actualizar conteos físicos, vigilar umbrales mínimos y auditar cada entrada, salida o merma en el Kardex.
3. **Logística de Distribución Asistida por Demanda (Subregión $\rightarrow$ Centros de Salud)**: El módulo analítico procesa la **densidad demográfica ($\text{hab/km}^2$)** y la **tasa de población objetivo (%)** del territorio de cada Centro de Salud para calcular cuotas óptimas, eficientes y equitativas sin exceder la capacidad local de refrigeración.

---

## 4. Ingreso al Sistema y Recuperación de Credenciales

### Acceso desde el Portal Central e Inicio de Sesión
1. Abra el portal principal (`index.html`) y pulse **Iniciar Sesión** en la esquina superior derecha, o acceda directamente a `client/src/pages/auth/login.html`.
2. En el recuadro **Selecciona tu Rol**, haga clic sobre el icono correspondiente a su nivel operativo:
   - **Centro Salud** (icono de hospital).
   - **Sub-región** (icono médico epidemiológico).
   - **Master** (icono de gobernanza nacional / MPPS).
3. Verifique el indicador textual `Acceso como: ...`, introduzca su **Usuario** y **Contraseña** institucionales y presione **Entrar**.

### Recuperación de Contraseña
1. En la pantalla de inicio de sesión, seleccione **¿Olvidaste tu contraseña?** (`recu-pass.html`).
2. Ingrese su correo institucional registrado (`@salud.gob.ve`) o usuario asignado para recibir las instrucciones de restablecimiento.

---

## 5. Guía del Rol: Gobernanza Nacional / Ente Maestro (MPPS)

Al autenticarse como **Master**, accederá a las herramientas rectoras nacionales:

### 5.1 Panel de Gobernanza y Macro-Estadísticas (`national-dashboard.html`)
- **Tarjetas de indicadores nacionales**: Visualice al instante las *Dosis Totales Aplicadas*, *Cobertura Nacional (%)*, *Subregiones Activas* y *Centros de Salud Operativos*.
- **Registro de Auditoría Forense**: Revise la tabla inferior en tiempo real con `ID Evento`, `Fecha y Hora`, `Usuario`, `Rol`, `Acción Ejecutada` y `Dirección IP`.
- **Accesos directos**: Navegue hacia la evaluación de oficios del MPPS, creación de jurisdicciones o catálogos maestros.

### 5.2 Evaluación de Solicitudes Escritas Subregionales (`mpps-approvals.html`)
Esta vista materializa la respuesta del **Ente Maestro (MPPS)** ante las solicitudes formales de las Subregiones:
1. Ubique en la **Bandeja Nacional de Solicitudes Escritas Formales** los oficios con estatus `EN_REVISION_MPPS`.
2. Haga clic sobre cualquier fila de la tabla para abrir la **Ficha de Auditoría Documental del Oficio Seleccionado**, donde podrá verificar la jurisdicción solicitante, el archivo PDF firmado y la exposición de motivos epidemiológicos.
3. Emita el dictamen correspondiente:
   - **Aprobar Total y Asignar Lote**: Autoriza el 100% de los volúmenes requeridos y habilita a la Subregión para registrar el ingreso físico de los lotes.
   - **Aprobación Parcial**: Autoriza una fracción ajustada según disponibilidad de la Reserva Nacional PAI.

### 5.3 Configuraciones Maestras y Catálogos (`settings.html`)
- Consulte la matriz de **Roles y Políticas RBAC** habilitados en la plataforma.
- Administre el **Catálogo Nacional de Inmunobiológicos (PAI)** revisando códigos oficiales (`VAC-BCG`, `VAC-POL`, `VAC-PENT`, `VAC-AMA`), esquemas recomendados y rangos normativos de almacenamiento térmico.

---

## 6. Guía del Rol: Subregión Sanitaria

En la barra superior del panel subregional dispone de una cinta rápida con las tres etapas del ciclo de abastecimiento regional:
`1. Solicitud Escrita al MPPS (Macro)` | `2. Control y Auditoría de Existencias` | `3. Logística Asistida por Demanda (Micro)`.

### 6.1 Gestión de Personal y Centros de Salud (`audit-view.html` y `create_health-center.html`)
1. En **Personal y Centros** (`audit-view.html`), verifique su código de autorización jurisdiccional (ej. `SUB-GUÁRICO-01`) y consulte la nómina de operadores asignados a cada establecimiento.
2. Haga clic sobre cualquier trabajador en la tabla para inspeccionar su ficha detallada en el recuadro inferior.
3. Para incorporar un nuevo funcionario sanitario, pulse **Agregar Nuevo Personal de Salud** (`create_health-center.html`), complete sus datos personales, ubicación geográfica, profesión, centro asignado y rol (`OPERADOR_VAC`, `COORDINADOR_CS` o `REGISTRADOR`) y presione **Cargar**.

### 6.2 Mecanismo de Solicitud Centralizada al MPPS — Oficio Escrito Formal (`mpps-requests.html`)
Utilice esta vista cuando el almacén subregional requiera reabastecimiento desde el nivel central:
1. **Datos del oficio**: Ingrese el **N° de Oficio** institucional (ej. `OF-MPPS-GU-2026-019`) y defina las fechas de **Inicio** y **Fin de Cobertura**.
2. **Especificación de volúmenes requeridos**:
   - Seleccione el **Biológico (PAI)** en el desplegable; el sistema mostrará automáticamente el *Stock subregional actual* y la *Demanda proyectada* para sugerir el volumen necesario.
   - Ajuste el campo **Volumen (Dosis)** y pulse **+ Añadir Biológico** para sumarlo al cuadro técnico del oficio (puede incluir varios biológicos en una misma solicitud escrita).
3. **Exposición de motivos**: Redacte el sustento técnico, demográfico y epidemiológico en el campo correspondiente. Observe cómo la **hoja de vista previa derecha** actualiza el documento formal en tiempo real.
4. **Soporte documental e impresión**:
   - Pulse **Imprimir Oficio** si desea generar el documento físico para firma y sello húmedo.
   - Adjunte el acta/oficio escaneado mediante el selector **Soporte Escrito Firmado y Sellado (PDF/Acta)**.
5. **Radicación**: Presione **Radicar ante MPPS**. El oficio quedará registrado en la bitácora inferior con estatus `EMITIDA_MPPS`. Cuando el MPPS cambie su estatus a `APROBADA_TOTAL` o `APROBADA_PARCIAL`, se habilitará el botón verde **Ingresar Lote Recibido**.

### 6.3 Control, Actualización y Auditoría de Inventario Subregional (`inventory.html`)
Esta herramienta permite gestionar físicamente los lotes almacenados en las instalaciones de la Subregión:

#### A. Registrar un lote aprobado por el MPPS
1. En el formulario izquierdo (**Registrar Lote Aprobado por MPPS**), seleccione el **Oficio MPPS** que respalda el ingreso.
2. Indique el **Código de Lote**, **Biológico**, **Fabricante**, **Fecha de Vencimiento**, **Cámara Fría y Temperatura** verificada al arribo, **Dosis Recibidas** y **Umbral Mínimo** de alerta.
3. Pulse **Incorporar Lote**. El lote se sumará inmediatamente a las existencias físicas disponibles y generará un asiento automático `INGRESO_MPPS` en el Kardex.

#### B. Actualizar y auditar existencias físicas (Arqueo, Ajustes y Mermas)
1. En el formulario derecho (**Actualizar y Auditar Existencia Física**), elija el **Lote a Auditar** (o pulse el botón **Auditar** directamente en la fila de la tabla de existencias).
2. Seleccione el **Tipo de Operación**:
   - *Arqueo / Actualización de Conteo Físico*: Sincroniza el saldo del sistema con el conteo físico real en cámara fría (`AJUSTE_INVENTARIO`).
   - *Baja Parcial por Merma / Cadena de Frío*: Descuenta dosis afectadas por rotura o excursión térmica (`MERMA_CADENA_FRIO`).
   - *Cambiar Estatus (Activo / Cuarentena)*: Bloquea preventivamente un lote para impedir su despacho o lo rehabilita tras validación técnica.
3. Ingrese la **Temperatura Verificada**, redacte el **Acta / Justificación de Auditoría Subregional** y presione **Aplicar y Auditar en Kardex**.

#### C. Filtros de Existencias y Kardex Forense
- Use las píldoras sobre la tabla de inventario (**Todos los Lotes**, **Alertas Stock Crítico**, **En Cuarentena**) para detectar biológicos por debajo del umbral mínimo y activar el botón directo **Pedir a MPPS**.
- En la sección inferior (**Kardex de Auditoría**), filtre por `Ingresos MPPS`, `Despachos Micro` o `Ajustes / Mermas` para auditar fecha, usuario responsable y variación exacta de dosis.

### 6.4 Logística de Distribución Asistida por Demanda Territorial (`distribution-analytics.html`)
Optimiza el despacho equitativo desde la Subregión hacia sus Centros de Salud subordinados:

1. **Configuración analítica**:
   - Seleccione el **Biológico PAI** a distribuir.
   - Elija el **Criterio de Equidad** del algoritmo territorial:
     - *Equilibrado*: Pondera 60% Tasa de Población Objetivo y 40% Densidad Demográfica.
     - *Priorizar Tasa de Población Objetivo*: Pondera 80% cohorte susceptible y 20% densidad.
     - *Priorizar Alta Densidad Demográfica*: Pondera 65% concentración urbana ($\text{hab/km}^2$) y 35% tasa objetivo, conservando piso mínimo de equidad rural.
2. **Interpretación de la Matriz Analítica Territorial**:
   - Para cada Centro de Salud subordinado se muestra su **Parroquia**, **Densidad Demográfica ($\text{hab/km}^2$)**, **Tasa de Población Objetivo (%)**, **Brecha Susceptible**, **Stock / Capacidad de Frío Local**, **Índice de Prioridad (`0–100`)** y la **Cuota Óptima Sugerida**.
   - **Detección automática de déficit Macro**: Si la demanda neta territorial supera el stock activo de la Subregión, el sistema despliega una franja de alerta roja, prorratea equitativamente el stock existente entre todos los centros y muestra un botón directo para **Emitir Oficio Escrito al MPPS** por el déficit restante.
3. **Ejecución del despacho**:
   - **Despacho global asistido**: Pulse **Ejecutar Despacho Equitativo Sugerido** para generar de una sola vez las órdenes de distribución (`DIST-2026-...`) de todos los centros subordinados.
   - **Despacho individual**: Pulse **Despachar** en la fila de un centro específico, verifique o ajuste las **Dosis a Enviar** y la **Temperatura del Termo (°C)** en el formulario inferior izquierdo y presione **Autorizar Despacho**.

---

## 7. Guía del Rol: Centro de Salud

Al ingresar como operador o coordinador de **Centro de Salud**, contará con las funciones clínicas y de control local:

### 7.1 Panel Principal Operativo (`health-center_home.html`)
Presenta cuatro accesos directos centrales: **Añadir Paciente**, **Ver Vacunas**, **Certificado Salud** e **Inventario Local**, además del botón de búsqueda rápida (lupa) en el encabezado.

### 7.2 Registro de Pacientes / Vacunados (`health-center_2.html`)
1. Complete los datos filiatorios del ciudadano: *Cédula*, *Nombres*, *Apellidos*, *Sexo*, *Fecha de Nacimiento* y *Grupo Sanguíneo*.
2. Seleccione la localización territorial (*Dirección*, *Estado*, *Municipio*, *Parroquia* y *Ciudad*) indispensable para alimentar las estadísticas demográficas del sistema.
3. Ingrese *Correo*, *Teléfono* y *Representante* (obligatorio en menores de edad) y pulse **Cargar** (o **Limpiar** para reiniciar el formulario).

### 7.3 Consulta y Aplicación de Esquema de Dosis (`health-center.html`)
1. En el panel izquierdo (**Datos del vacunado**) verifique la identidad, grupo sanguíneo y contacto del paciente.
2. En el panel central se listan los biológicos del esquema nacional (*BCG, Antipolio, Triple Bacteriana, Trivalente Viral, Pentavalente, Toxoide Tetánica, Antihepatitis B, Antiamarílica y Anti Haemophilus*).
3. Los círculos verdes con marca `✓` representan dosis aplicadas. Haga clic sobre el siguiente botón circular disponible para registrar una nueva dosis aplicada.
4. Desde la tarjeta lateral derecha puede pasar directamente a **Emitir Certificado** para ese paciente.

### 7.4 Inventario Local y Peticiones Digitales a la Subregión (`center-inventory.html`)
1. **Solicitar Biológico a la Subregión (Canal Digital Micro)**:
   - Seleccione el **Biológico PAI**, indique las **Dosis Requeridas**, el nivel de **Prioridad** (`NORMAL`, `ALTA` o `EMERGENCIA_EPIDEMIOLOGICA`) y la observación operativa.
   - Pulse **Enviar Petición Digital**. A diferencia de la Subregión, el Centro de Salud no redacta oficios al MPPS; su petición viaja digitalmente al motor demográfico de su Subregión adscrita.
2. **Confirmar Despachos Subregionales en Tránsito**:
   - En el panel derecho (**Despachos Subregionales por Recibir**), revise el número de orden, lote y temperatura de arribo del termo.
   - Presione **Recibir** para confirmar la conformidad física e incorporar automáticamente las dosis a la tabla inferior de **Existencias Físicas Disponibles en el Refrigerador del Centro de Salud**.

### 7.5 Emisión de Certificados de Salud (`health-center-gente.html`)
1. Verifique los datos del paciente en la columna izquierda.
2. Indique la **Ocupación o puesto de trabajo** (ej. *Manipulador de Alimentos*).
3. Adjunte los soportes digitales exigidos: *Hematología completa y glicemia*, *Coproparasitológico y urológico*, *Serología VDRL y VIH*, *Exudado faríngeo / piel*, *Citología* (según aplique), *Constancia de toxoide tetánico y hepatitis B*, *Declaración médica de aptitud* y *Sello húmedo institucional*.
4. Indique la fecha de emisión, los datos del médico examinador y presione **Cargar** para generar el código único de validación (`CERT-2026-...`).

---

## 8. Guía del Portal Público Ciudadano

Accesible sin credenciales desde la pantalla de inicio de sesión o directamente en `client/src/pages/vac-card.html`:
1. Introduzca el número de **Cédula** (ej. `V-18421090`) en el buscador central y presione el botón de lupa.
2. Revise en pantalla el resumen del titular (*Nombre*, *Apellido*, *Sexo*) y el estatus general de su esquema de vacunación.
3. Presione **Enviar información al correo** para recibir el carnet digital de inmunización con código QR de verificación, o haga clic en **Ver Esquema Gráfico Detallado**.

---

## 9. Referencia de Estatus, Alertas y Cadena de Frío

| Categoría | Etiqueta / Indicador | Significado Operativo |
| :--- | :--- | :--- |
| **Solicitud MPPS (Macro)** | `EMITIDA_MPPS` / `EN_REVISION_MPPS` | Oficio escrito radicado y en espera de dictamen por el Ente Maestro. |
| **Solicitud MPPS (Macro)** | `APROBADA_TOTAL` / `APROBADA_PARCIAL` | Autorizada por el MPPS; habilita el ingreso de lotes en el inventario subregional. |
| **Inventario Subregional** | `ÓPTIMO` | Existencias libres superiores al umbral mínimo configurado. |
| **Inventario Subregional** | `BAJO UMBRAL` | Existencia igual o inferior al mínimo; recomienda emitir Oficio Escrito al MPPS. |
| **Inventario Subregional** | `CUARENTENA` | Lote bloqueado temporalmente para despacho mientras se audita su cadena de frío. |
| **Distribución Micro** | `100% CUBIERTO` | El stock subregional cubre toda la brecha demográfica de los centros subordinados. |
| **Distribución Micro** | `PRORRATEO EQUITATIVO` | El stock subregional es menor a la demanda; se reparte proporcionalmente según prioridad territorial y alerta déficit Macro. |
| **Cadena de Frío Estándar** | `+2.0 °C a +8.0 °C` | Rango normativo de conservación para vacunas refrigeradas (BCG, Pentavalente, SRP, TT, FA). |
| **Congelación PAI** | `-20.0 °C a -15.0 °C` | Rango de conservación en congelador para lotes específicos de Antipolio Oral. |

---

## 10. Integración con Controladores y Endpoints del Servidor (MVC)

Cada pantalla descrita en este manual está respaldada por su respectivo controlador y modelo transaccional dentro del directorio limpio `server/`:

| Módulo / Vista de Usuario | Controlador (`server/controllers/`) | Modelo (`server/models/`) | Operaciones Validables en Servidor |
| :--- | :--- | :--- | :--- |
| **Inicio de Sesión y Recuperación** (`login.html`, `recu-pass.html`) | `AuthController.ts` | `UserModel.ts` | Verificación de credenciales, correspondencia estricta de rol RBAC y auditoría de acceso (`POST /api/auth/login`). |
| **Gobernanza Nacional y Bandeja MPPS** (`national-dashboard.html`, `mpps-approvals.html`, `settings.html`) | `MasterGovernanceController.ts` | `UserModel.ts`, `MppsRequestModel.ts` | Macro-estadísticas PAI, bitácora forense y dictamen central `APROBADA_TOTAL` / `APROBADA_PARCIAL` / `RECHAZADA` (`PATCH /api/master/solicitudes-mpps/:id/dictamen`). |
| **Solicitud Centralizada al MPPS** (`mpps-requests.html`) | `MppsRequestController.ts` | `MppsRequestModel.ts` | Regla 1: Exige rol `SUBREGION`, número de oficio formal, archivo `.pdf` firmado y volúmenes requeridos (`POST /api/subregion/solicitudes-mpps`). |
| **Inventario, Kardex y Personal Subregional** (`inventory.html`, `audit-view.html`, `create_health-center.html`) | `SubregionInventoryController.ts` | `SubregionInventoryModel.ts`, `UserModel.ts` | Regla 2: Ingreso de lotes aprobados por el MPPS, validación de vencimiento/cadena de frío, arqueos físicos, mermas y cuarentena (`POST /api/subregion/inventario/ingreso-mpps`, `PATCH /api/subregion/inventario/auditoria`). |
| **Distribución Asistida por Demanda** (`distribution-analytics.html`) | `DistributionAnalyticsController.ts` | `CenterRequestModel.ts`, `DistributionModel.ts`, `SubregionInventoryModel.ts` | Regla 3: Cálculo de densidad demográfica ($\text{hab/km}^2$) y tasa de población objetivo (%), prorrateo equitativo, alerta Macro y despacho en frío (`GET /api/subregion/:id/distribucion/matriz`, `POST /api/subregion/distribucion/despachar`). |
| **Operación Clínica, Stock Local y Portal Ciudadano** (`health-center/*.html`, `vac-card.html`) | `HealthCenterController.ts` | `PatientRecordModel.ts`, `CenterRequestModel.ts` | Registro de pacientes, consulta ciudadana por cédula, aplicación de dosis con descuento local, certificados médicos, peticiones digitales Micro y recepción de despachos (`POST /api/centro-salud/peticiones`). |

---

## 11. Preguntas Frecuentes y Solución de Problemas

**1. ¿Por qué un Centro de Salud no tiene opción para enviar solicitudes al MPPS?**
Por regla de negocio institucional, las solicitudes hacia el **MPPS (Ente Maestro)** están centralizadas exclusivamente en las **Subregiones Sanitarias** mediante Oficio Escrito Formal. Los Centros de Salud canalizan sus requerimientos digitalmente hacia su Subregión competente desde **Inventario Local**.

**2. ¿Qué ocurre si al calcular la distribución por demanda el stock subregional no alcanza para todos los Centros de Salud?**
El motor analítico aplica automáticamente un **prorrateo equitativo** ponderado por densidad demográfica y tasa de población objetivo para no dejar desasistido a ningún centro (incluyendo zonas rurales), y muestra un enlace directo para generar el **Oficio Escrito al MPPS** por el volumen faltante.

**3. ¿Cómo corrijo una diferencia entre el conteo físico en la cámara fría y el saldo del sistema?**
En el panel **Inventario Subregional** (`inventory.html`), utilice el formulario **Actualizar y Auditar Existencia Física**, elija la operación *Arqueo / Actualización de Conteo Físico*, ingrese la cantidad real contada y redacte el acta justificativa. La diferencia quedará registrada de forma transparente en el **Kardex de Auditoría**.

**4. ¿Qué debo hacer si un lote sufrió una desviación de temperatura durante el transporte?**
En **Inventario Subregional**, seleccione el lote afectado y aplique la operación *Cambiar Estatus (Activo / Cuarentena)* mientras se evalúa su viabilidad, o registre *Baja Parcial por Merma / Cadena de Frío* indicando las dosis descartadas y el número de acta técnica.

---

## 12. Verificación del Puente entre el Proyecto y la Base de Datos

El puente de comunicación entre el servidor de **AU Corporation** (`server/`) y la base de datos relacional **MySQL (`au_corporation_db`)** se gestiona a través del pool de conexiones en `server/config/database.ts` (controlador `mysql2/promise`) y el middleware de diagnóstico descentralizado en `server/middlewares/databaseConnectionMiddleware.ts`.

Antes de iniciar operaciones clínicas o logísticas, el administrador técnico o coordinador puede comprobar que el puente está operativo siguiendo estos **4 pasos**:

### Paso 1. Verificar variables de entorno de conexión
Asegúrese de que las variables de entorno coincidan con su instancia local o institucional de MySQL (si no se definen, el sistema usa los valores por defecto):

| Variable de Entorno | Valor por Defecto | Descripción |
| :--- | :--- | :--- |
| `DB_HOST` | `127.0.0.1` | Dirección IP o nombre de host del servidor MySQL. |
| `DB_PORT` | `3306` | Puerto TCP del motor MySQL. |
| `DB_USER` | `root` | Usuario MySQL con permisos sobre `au_corporation_db`. |
| `DB_PASSWORD` | *(vacío)* | Contraseña del usuario de base de datos. |
| `DB_NAME` | `au_corporation_db` | Nombre exacto del esquema 3FN creado por `database/schema.sql`. |
| `DB_POOL_LIMIT` | `10` | Número máximo de conexiones simultáneas en el pool. |

### Paso 2. Confirmar que el motor MySQL y el esquema 3FN existen
Desde la terminal o consola de MySQL, verifique que el servicio esté activo y que el esquema contenga las **25 tablas base**, **2 vistas analíticas** y **5 triggers**:

```sql
USE au_corporation_db;
SHOW FULL TABLES;
SHOW TRIGGERS;
```

- **Resultado esperado:** 25 registros con `Table_type = BASE TABLE`, 2 vistas (`vw_existencias_subregion`, `vw_analisis_territorial_distribucion`) y 5 triggers activos (`trg_*`).

### Paso 3. Probar la conectividad directa del puente (Ping desde Node.js)
Compile el proyecto y ejecute la función de verificación del middleware de base de datos para medir conectividad, latencia y conteo de tablas en vivo:

```bash
# 1. Compilar TypeScript hacia ./dist
npm run build

# 2. Ejecutar prueba directa del puente Proyecto <-> MySQL
node -e "const { verificarPuenteBaseDatos } = require('./dist/middlewares/databaseConnectionMiddleware.js'); verificarPuenteBaseDatos(undefined, true).then(r => { console.log(JSON.stringify(r, null, 2)); process.exit(r.conectado ? 0 : 1); });"
```

- **Indicador de puente saludable:** La salida JSON muestra `"conectado": true`, `"baseDatos": "au_corporation_db"`, `"tablasDetectadas": 25` y una `"latenciaMs"` baja (típicamente `< 100 ms` en red local).

### Paso 4. Verificar la respuesta de la API REST en ejecución
Inicie el servidor (`npm start`) y consulte un endpoint de lectura real que ejecute una consulta SQL contra MySQL:

```bash
# Consulta de verificación contra el catálogo PAI en MySQL
curl http://localhost:3000/api/master/catalogos

# Si el endpoint de salud del middleware está montado:
curl http://localhost:3000/api/health/db
```

- **Puente operativo:** El servidor devuelve `HTTP 200` con `"ok": true` y el listado de vacunas (`catalogoVacunas`) o el estado de salud del esquema.
- **Puente caído:** El servidor devuelve `HTTP 503` (con el middleware activo) o `HTTP 500` con el código de error de conexión.

### Tabla de Diagnóstico Rápido ante Fallos del Puente

| Síntoma / Código de Error | Causa Probable | Acción Correctiva |
| :--- | :--- | :--- |
| `ECONNREFUSED` | El servicio MySQL está detenido o escucha en otro puerto/host. | Iniciar el servicio MySQL y verificar `DB_HOST` y `DB_PORT`. |
| `ER_ACCESS_DENIED_ERROR` | Usuario o contraseña incorrectos en `DB_USER` / `DB_PASSWORD`. | Corregir credenciales y verificar permisos `GRANT` en MySQL. |
| `ER_BAD_DB_ERROR` | La base de datos `au_corporation_db` no ha sido creada. | Ejecutar `mysql -u root -p < database/schema.sql`. |
| `ER_NO_SUCH_TABLE` | El esquema está incompleto o corrupto (`tablasDetectadas < 25`). | Re-ejecutar `database/schema.sql` en una base limpia. |
| `SQLSTATE 45000` (`HTTP 422`) | El puente **sí funciona**, pero un trigger bloqueó una operación que viola las Reglas Macro/Micro (ej. despacho sin análisis demográfico factible o stock insuficiente). | Revisar el mensaje devuelto y cumplir el requisito normativo correspondiente antes de reintentar. |

---

## 13. Recomendaciones para el Manejo de Datos dentro del Sistema de Información AU

Para preservar la integridad epidemiológica, la trazabilidad legal y la seguridad de la información clínica dentro del **Sistema de Información AU**, todo usuario y administrador debe aplicar las siguientes buenas prácticas:

### 13.1 Calidad e Integridad de Datos Clínicos y Demográficos
1. **Normalización de cédulas y filiación:** Registre siempre la cédula con prefijo estándar (`V-`, `E-`, `P-`) sin espacios ni puntos, verificando nombres, apellidos, fecha de nacimiento y grupo sanguíneo antes de guardar para evitar historiales duplicados.
2. **Localización territorial obligatoria:** Asigne correctamente el **Estado, Municipio y Parroquia** de cada paciente y centro de salud. Estos datos alimentan directamente las `estadisticas_demograficas` y el motor de la **Regla 3 (Distribución Asistida por Demanda)**.
3. **Actualización periódica de cohortes demográficas:** Las Subregiones deben mantener actualizados los censos de población total y población objetivo anual por parroquia para que las cuotas sugeridas reflejen la necesidad epidemiológica real.

### 13.2 Control de Inventario Biológico y Cadena de Frío
4. **Prohibición de ediciones manuales en base de datos:** Nunca modifique saldos de `inventario_subregion` o `inventario_centro_salud` directamente por SQL. Toda entrada, salida, merma o arqueo debe procesarse desde la interfaz/API para generar su asiento inmutable en `movimientos_inventario` (**Kardex**).
5. **Aplicación del principio FEFO (*First Expired, First Out*):** Priorice siempre el despacho y aplicación de los lotes activos con fecha de vencimiento más próxima, verificando que ningún lote vencido ingrese ni permanezca en estatus `ACTIVO`.
6. **Registro estricto de cadena de frío:** Documente la temperatura real del termo o cámara fría en cada recepción y traslado (`+2.0 °C a +8.0 °C` para biológicos refrigerados y `-20.0 °C a -15.0 °C` para congelación PAI). Ante cualquier excursión térmica, pase el lote a **`CUARENTENA`** de inmediato hasta dictamen técnico.
7. **Arqueos físicos frecuentes con acta justificativa:** Realice conteos físicos periódicos en almacenes subregionales y refrigeradores locales; cualquier diferencia debe registrarse como `AJUSTE_INVENTARIO` o `MERMA_CADENA_FRIO` con acta técnica firmada.

### 13.3 Cumplimiento de Reglas Institucionales (Macro y Micro)
8. **Respeto a la jerarquía de abastecimiento:** Los Centros de Salud deben canalizar requerimientos exclusivamente por el canal digital Micro hacia su Subregión; únicamente las Subregiones radican **Oficios Escritos Formales en PDF** ante el MPPS.
9. **Trazabilidad documental completa:** Conserve los archivos `.pdf` de oficios firmados y sellados, así como los soportes de laboratorio de los Certificados de Salud, con nomenclatura clara y legible para auditorías del Ente Maestro.
10. **No omitir la compuerta de factibilidad demográfica:** Toda aprobación y despacho Micro debe contar con su dictamen registrado en `analisis_factibilidad_demografica` (`es_factible = TRUE`).

### 13.4 Seguridad, Privacidad y Control de Acceso (RBAC)
11. **Cuentas individuales e intransferibles:** Cada operador, registrador, médico examinador, coordinador o auditor debe operar únicamente con su usuario personal. Compartir credenciales invalida la trazabilidad legal de `auditoria_seguridad`.
12. **Principio de mínimo privilegio:** Asigne a cada funcionario exclusivamente el rol RBAC requerido para su labor (`OPERADOR_VAC`, `REGISTRADOR`, `MEDICO_EXAMINADOR`, `COORDINADOR_CS`, `SUBREGION` o `MASTER`) y desactive (`activo = FALSE`) de inmediato las cuentas de personal egresado o trasladado.
13. **Protección de datos sensibles y cierre de sesión:** Al tratarse de datos clínicos y exámenes serológicos, cierre sesión al finalizar la jornada en equipos compartidos y evite descargar o compartir listados de pacientes por canales no oficiales.
14. **Gestión segura de secretos:** En despliegues productivos, almacene `DB_PASSWORD` y `AU_AUTH_SECRET` en variables de entorno protegidas (archivo `.env` excluido del repositorio Git) y utilice contraseñas robustas.

### 13.5 Respaldos, Auditoría Forense y Continuidad Operativa
15. **Copias de seguridad programadas:** Ejecute respaldos diarios automatizados de `au_corporation_db` (por ejemplo con `mysqldump --single-transaction --routines --triggers au_corporation_db > backup_au_YYYYMMDD.sql`) y verifique periódicamente su restauración en un entorno de pruebas.
16. **Inmutabilidad de bitácoras:** Nunca elimine ni altere registros históricos de `auditoria_seguridad` ni de `movimientos_inventario`; revíselos periódicamente desde el panel **Master** para detectar accesos anómalos o patrones irregulares de consumo.
