# Guía de Evaluación: Enlace y Preparación de la Base de Datos (`au_corporation_db`)

Esta guía establece una secuencia verificable de **7 pasos** para determinar si la base de datos del **Sistema de Información AU** está correctamente enlazada con el servidor y si ya se encuentra lista para la carga de datos operativos.

---

## Paso 1. Verificar que el servicio MySQL está activo
Confirme que el motor MySQL 8.0+ (o MariaDB 10.5+) esté encendido y escuchando en el puerto configurado (por defecto `3306`):

```powershell
# En Windows (PowerShell):
Get-Service | Where-Object { $_.Name -match "mysql|mariadb" }
Test-NetConnection -ComputerName 127.0.0.1 -Port 3306
```

- **Criterio de éxito:** `TcpTestSucceeded : True`.

---

## Paso 2. Validar las credenciales y variables del puente
Verifique que las variables usadas por `server/config/database.ts` correspondan a su instancia de MySQL:

| Variable | Valor por Defecto | Verificación |
| :--- | :--- | :--- |
| `DB_HOST` | `127.0.0.1` | Host o IP donde corre MySQL. |
| `DB_PORT` | `3306` | Puerto abierto del motor. |
| `DB_USER` | `root` | Usuario con permisos `SELECT, INSERT, UPDATE, DELETE`. |
| `DB_PASSWORD` | *(vacío)* | Clave válida del usuario MySQL. |
| `DB_NAME` | `au_corporation_db` | Nombre exacto del esquema. |

---

## Paso 3. Cargar y verificar la estructura 3FN (Tablas, Vistas y Triggers)
Si aún no ha inicializado el esquema, ejecute:

```bash
mysql -u root -p < database/schema.sql
```

Luego valide que todos los objetos estructurales existan:

```sql
USE au_corporation_db;
SELECT COUNT(*) AS tablas_base FROM information_schema.tables
 WHERE table_schema = 'au_corporation_db' AND table_type = 'BASE TABLE';
SELECT COUNT(*) AS vistas FROM information_schema.views
 WHERE table_schema = 'au_corporation_db';
SELECT COUNT(*) AS triggers_activos FROM information_schema.triggers
 WHERE trigger_schema = 'au_corporation_db';
```

- **Criterio de éxito:** `tablas_base = 25`, `vistas = 2`, `triggers_activos = 5`.

---

## Paso 4. Cargar y validar las Semillas Geográficas y la Cuenta Única Master
Aplique los archivos semilla idempotentes ubicados en `database/seeds/`:

```bash
mysql -u root -p < database/seeds/01_geografia_venezuela.sql
mysql -u root -p < database/seeds/02_usuario_master.sql
```

Verifique los conteos mínimos en SQL:

```sql
SELECT
  (SELECT COUNT(*) FROM roles) AS roles,
  (SELECT COUNT(*) FROM vacunas) AS vacunas,
  (SELECT COUNT(*) FROM estados_subregiones) AS estados,
  (SELECT COUNT(*) FROM municipios) AS municipios,
  (SELECT COUNT(*) FROM parroquias) AS parroquias,
  (SELECT COUNT(*) FROM usuarios u INNER JOIN roles r ON r.id_rol = u.id_rol WHERE r.codigo_rol = 'MASTER' AND u.activo = TRUE) AS usuarios_master;
```

- **Criterio de éxito:** `roles = 6`, `vacunas = 9`, `estados = 24`, `municipios >= 50`, `parroquias >= 75`, `usuarios_master = 1`.

---

## Paso 5. Ejecutar el Evaluador Automatizado del Proyecto (Prueba Completa + Transacción ACID)
Compile el proyecto y ejecute el script diagnóstico que valida conectividad, latencia, esquema, semillas y una **prueba real de `INSERT` + `ROLLBACK`** (sin ensuciar datos):

```bash
npm run build
node dist/scripts/evaluar-bd.js
```

- **Criterio de éxito:** Todos los pasos en estado `[OK]` y mensaje final:
  `DICTAMEN FINAL: BASE DE DATOS ENLAZADA Y 100% LISTA PARA CARGAR DATOS.`

---

## Paso 6. Verificar el enlace en vivo a través de la API HTTP
Inicie el servidor (`npm start`) y consulte los dos endpoints de comprobación:

```bash
# 1. Salud del puente y conteo de tablas
curl http://localhost:3000/api/health/db

# 2. Lectura real de las semillas geográficas (consumidas por los formularios)
curl http://localhost:3000/api/geografia/catalogo
```

- **Criterio de éxito:** Ambos devuelven `HTTP 200` con `"ok": true`, `"esquemaCompleto": true` y el listado completo de `estados`, `municipios` y `parroquias`.

---

## Paso 7. Checklist Final de Dictamen (Lista para Cargar Datos)

- [ ] Servicio MySQL activo y accesible (`Paso 1`).
- [ ] Variables `DB_*` configuradas y probadas (`Paso 2`).
- [ ] `25` tablas, `2` vistas y `5` triggers presentes (`Paso 3`).
- [ ] Semillas geográficas (`24` estados + municipios + parroquias) y cuenta única `MASTER` cargadas (`Paso 4`).
- [ ] `node dist/scripts/evaluar-bd.js` finalizado con código de salida `0` (`Paso 5`).
- [ ] `/api/health/db` y `/api/geografia/catalogo` respondiendo `HTTP 200` (`Paso 6`).
- [ ] Formularios de registro (`health-center_2.html` y `create_health-center.html`) mostrando selectores en cascada **Estado → Municipio → Parroquia → Ciudad**.
