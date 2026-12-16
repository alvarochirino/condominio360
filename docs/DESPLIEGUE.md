# Despliegue de CONDOMINIO 360

## 1. Producción mínima recomendada (VPS con Docker Compose)

Un servidor (VPS) con 4 vCPU, 8 GB de RAM y 80 GB SSD, Ubuntu 24.04, Docker y Docker Compose.
Tres subdominios apuntando a su IP:

| Subdominio | Servicio | Uso |
|---|---|---|
| `app.<dominio>` | `web` (nginx) | Panel de administración |
| `api.<dominio>` | `api` | API + WebSocket para la app móvil |
| `ocpp.<dominio>` | `ocpp` | WSS para los cargadores |

```bash
git clone git@github.com:<cuenta>/condominio360.git /opt/condominio360
cd /opt/condominio360
cp infra/.env.example infra/.env     # completar secretos: openssl rand -hex 32
docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build
docker compose -f infra/docker-compose.yml exec api npx prisma db seed   # sólo si querés datos de demostración
```

HTTPS: agregar un contenedor Caddy con `infra/Caddyfile` (certificados automáticos) o usar el
balanceador del proveedor. **Los endpoints `/api/v1/internal/*` y `/commands/*` no deben ser públicos**
(el Caddyfile ya los bloquea).

## 2. Railway (desde GitHub)

Tres servicios Docker del mismo repositorio, PostgreSQL administrado y un volumen para los archivos subidos.
La configuración de cada servicio está versionada en [`infra/railway/`](../infra/railway) (Config as Code).

| Servicio en Railway | Dockerfile | Config | Puerto | Dominio produccion | Dominio demo |
|---|---|---|---|---|---|
| `api` | `apps/api/Dockerfile` | `/infra/railway/api.json` | 3000 | `api.<dominio>` | `demo-api.<dominio>` |
| `web` | `apps/web-admin/Dockerfile` | `/infra/railway/web.json` | 80 | `app.<dominio>` | `demo-app.<dominio>` |
| `ocpp` | `apps/ocpp-gateway/Dockerfile` | `/infra/railway/ocpp.json` | 9000 | `ocpp.<dominio>` | dominio `*.up.railway.app` |
| `Postgres` | plantilla PostgreSQL de Railway | — | 5432 | sin dominio público | sin dominio público |

> Los nombres de los servicios importan: las variables usan `${{api.RAILWAY_PRIVATE_DOMAIN}}`,
> `${{ocpp.RAILWAY_PRIVATE_DOMAIN}}` y `${{Postgres.DATABASE_URL}}`. Si los cambiás, ajustá las referencias.

### 2.1 Entornos

| Entorno | Antes de cada despliegue de `api` (`preDeployCommand`) | Datos |
|---|---|---|
| `produccion` | `npx prisma migrate deploy` | Sin datos de demostración. El superadministrador y el primer condominio se crean una vez con `npm run db:bootstrap` (ver 2.5) |
| `demo` | `npm run deploy:demo` = migraciones + `prisma/seed-if-empty.mjs` | Si la base está vacía carga el seed del prototipo (`prisma db seed`); si ya tiene usuarios no lo repite, así un redespliegue no duplica cargos ni pagos |

El cambio por entorno ya está en `infra/railway/api.json` (bloque `environments.demo`): el entorno debe llamarse
exactamente `demo`. Cualquier otro nombre (`produccion`) usa el comportamiento base, que sólo migra.

### 2.2 Pasos en el panel de Railway

1. **Proyecto**: *New Project → Deploy from GitHub repo* → elegí el repositorio (rama `main`). Railway crea un
   servicio; renombralo `api`.
2. **Configuración de cada servicio** (*Settings*):
   - *Source → Root Directory*: vacío (raíz del repo; los Dockerfiles copian `packages/shared`).
   - *Config-as-code → Railway Config File*: `/infra/railway/api.json` (en `web` y `ocpp`, su archivo).
     Con eso quedan el Dockerfile, el comando previo al despliegue, el healthcheck, la política de reinicio y las
     *watch paths* (sólo se redespliega el servicio cuyos archivos cambiaron).
3. **Más servicios**: *+ New → GitHub Repo* (mismo repositorio) dos veces → `web` y `ocpp`, cada uno con su
   archivo de configuración. *+ New → Database → PostgreSQL* → nombre `Postgres`.
4. **Volumen**: clic derecho sobre `api` → *Attach Volume* → mount path `/app/apps/api/uploads`.
   Los volúmenes se montan como root y la imagen corre como `node`: por eso `api` lleva `RAILWAY_RUN_UID=0`.
5. **Entornos**: *Project Settings → Environments*: renombrá `production` a `produccion` y creá `demo`
   duplicando `produccion`. En `demo` el volumen y la base son otros; **generá secretos nuevos** (no copies
   los de produccion) y cambiá las URLs a los dominios `demo-…`.
6. **Variables** (tablas de 2.3, en cada entorno). `INTERNAL_API_KEY` conviene definirla una vez por entorno en
   *Project Settings → Shared Variables* y referenciarla con `${{shared.INTERNAL_API_KEY}}`.
7. **Dominios**: en cada servicio, *Settings → Networking → Custom Domain* con el puerto de la tabla. Railway da
   un registro `CNAME` (y un `TXT` de verificación) que se carga en el DNS del dominio. El certificado HTTPS es
   automático. `Postgres` no lleva dominio público.
8. **Réplicas**: dejá **1 réplica** en `api` (volumen y Socket.IO en memoria) y en `ocpp` (las conexiones de los
   cargadores viven en memoria del gateway).
9. **Desplegar**: *Deploy* en `Postgres`, luego `api` (aplica migraciones; en demo, siembra), `ocpp` y `web`.
   Cada push a `main` redespliega sólo lo que cambió.

### 2.3 Variables por servicio

Valores marcados **secreto**: generalos con `openssl rand -hex 32`, distintos por entorno, y cargalos sólo en
Railway (nunca en el repositorio ni en `infra/railway/*.json`).

**`api`**

| Variable | produccion | demo |
|---|---|---|
| `NODE_ENV` | `production` | `production` |
| `PORT` | `3000` | `3000` |
| `DATABASE_URL` | `${{Postgres.DATABASE_URL}}` | `${{Postgres.DATABASE_URL}}` |
| `JWT_ACCESS_SECRET` | **secreto** | **secreto** |
| `JWT_ACCESS_TTL` · `JWT_REFRESH_TTL_DAYS` | `15m` · `30` (opcionales) | ídem |
| `INTERNAL_API_KEY` | `${{shared.INTERNAL_API_KEY}}` (**secreto**) | ídem |
| `OCPP_GATEWAY_URL` | `http://${{ocpp.RAILWAY_PRIVATE_DOMAIN}}:9000` | ídem |
| `PUBLIC_URL` | `https://api.<dominio>` | `https://demo-api.<dominio>` |
| `CORS_ORIGINS` | `https://app.<dominio>` | `https://demo-app.<dominio>` |
| `STORAGE_DRIVER` | `local` | `local` |
| `STORAGE_LOCAL_DIR` | `/app/apps/api/uploads` (mount del volumen) | ídem |
| `RAILWAY_RUN_UID` | `0` (permiso de escritura en el volumen) | `0` |
| `PAYMENT_WEBHOOK_SECRET` | **secreto** (el mismo que se configure en la pasarela) | **secreto** |
| `EXPO_ACCESS_TOKEN` | **secreto** (push con Expo; opcional) | opcional |

**`ocpp`**

| Variable | Valor (ambos entornos) |
|---|---|
| `PORT` | `9000` |
| `API_URL` | `http://${{api.RAILWAY_PRIVATE_DOMAIN}}:3000/api/v1` |
| `INTERNAL_API_KEY` | `${{shared.INTERNAL_API_KEY}}` |
| `HEARTBEAT_INTERVAL` | `300` (segundos; opcional) |

**`web`**

| Variable | Valor (ambos entornos) |
|---|---|
| `PORT` | `80` |
| `API_UPSTREAM` | `${{api.RAILWAY_PRIVATE_DOMAIN}}:3000` |

El nginx del panel (`apps/web-admin/nginx.conf.template`) reenvía `/api/`, `/socket.io/` y `/docs` a
`API_UPSTREAM` por la red privada (`api.railway.internal`), vuelve a resolver el nombre cada 10 s (una nueva IP
de la API tras un redespliegue no corta el proxy) y responde 404 a `/api/v1/internal/*`. Con Docker Compose
el valor por defecto sigue siendo `api:3000`. El panel usa la API en su mismo dominio (`/api/v1`), sin CORS.

**`Postgres`**: lo administra Railway (`DATABASE_URL`, `PGPASSWORD`, etc.). No hay que cargar nada.

**App móvil**: `EXPO_PUBLIC_API_URL=https://api.<dominio>/api/v1` en el perfil `production` de
`apps/mobile/eas.json` (y `https://demo-api.<dominio>/api/v1` para un build de prueba contra la demo).

### 2.4 Seguridad en Railway

- En Railway no hay Caddy delante: `/api/v1/internal/*` (en `api.<dominio>`) y `/commands/*` (en
  `ocpp.<dominio>`) son alcanzables desde Internet, pero **exigen `X-Internal-Key`**. Usá una clave larga y
  aleatoria. El tráfico API ↔ gateway va por la red privada (`*.railway.internal`).
- La API escucha en `::` (IPv4 e IPv6), que es lo que necesita la red privada de Railway.
- `Postgres` sin dominio público. Activá los respaldos del volumen de `Postgres` y del volumen de `api`
  (*Volume → Backups*) en `produccion`.

### 2.5 Primer arranque de produccion: superadministrador y primer condominio

Con la [CLI de Railway](https://docs.railway.com/guides/cli) (`npm i -g @railway/cli`):

```bash
railway login
railway link                       # elegí el proyecto
railway environment produccion
railway ssh --service api          # abre una consola dentro del contenedor (/app/apps/api)

# dentro del contenedor:
BOOTSTRAP_PASSWORD='<clave de 12+ caracteres>' npm run db:bootstrap -- \
  --email admin@<dominio> --name "Nombre Apellido" \
  --org "Nombre de la administradora" --condo "Nombre del condominio" \
  --address "Dirección" --city "Santa Cruz de la Sierra" \
  --modules CORE,COMMUNITY,PAY,ACCESS,FACILITY,ANALYTICS
```

El script (`apps/api/prisma/bootstrap.mjs`) crea el superadministrador, la organización, el condominio con los
módulos indicados y la membresía, y deja el registro en la auditoría. Si ya existe un superadministrador no hace
nada. La clave va por variable de entorno para que no quede en el historial de argumentos. SMART CHARGE y
SMART ENERGY se activan después desde **Plataforma**, cuando el condominio tenga cargadores o FV. El resto del
personal se crea desde el panel.

### 2.6 Demo

- La demo queda con los usuarios del seed (contraseña `Demo2026!`, ver README). Es pública: no cargues datos reales.
- Para reiniciarla desde cero: `railway environment demo && railway ssh --service api` y dentro
  `npx prisma migrate reset --force` (borra la base, migra y vuelve a sembrar).
- Un cargador simulado contra la demo:
  `npm run simulate:charger -- --id TOBOROCHI-CP01 --url wss://<dominio-ocpp-demo>.up.railway.app/ocpp`.

### 2.7 Demo provisoria en la prueba gratuita

Para mostrar la demo mientras dura la prueba gratuita de Railway (crédito de 5 USD, hasta 5 servicios y 1 GB
por servicio): **sólo el entorno `demo`**, sin `produccion`. Entran holgados:

| Servicio | ¿Hace falta? | Para qué |
|---|---|---|
| `Postgres` | Sí | Base de la demo (se siembra sola) |
| `api` | Sí, con volumen | API, archivos subidos y simulación de energía |
| `web` | Sí | Panel en el navegador |
| `ocpp` | Opcional | Sólo si vas a conectar el cargador simulado (o uno real) por WSS. Sin él, la demo funciona igual: los cargadores del seed se ven, pero no cambian de estado en vivo |

Pasos (los de 2.2, con estas diferencias):

1. **Un solo entorno y que se llame `demo`.** Railway crea el proyecto con el entorno `production`: renombralo a
   `demo` en *Project Settings → Environments* **antes del primer despliegue de `api`**. Ese nombre es el que
   activa la siembra automática (`environments.demo` en `infra/railway/api.json`); con otro nombre la base queda
   vacía, sólo con las tablas.
2. Creá `Postgres`, `api` (con volumen en `/app/apps/api/uploads`), `web` y, si lo necesitás, `ocpp`, cada uno con
   su archivo de `infra/railway/`.
3. **Dominios**: usá los que genera Railway (*Settings → Networking → Generate Domain*, con el puerto de la tabla de
   2.2), por ejemplo `api-demo-xxxx.up.railway.app`. Si tu plan lo permite, podés usar `demo-api.<dominio>` y
   `demo-app.<dominio>`. En cualquier caso cargá esas URLs en las variables de `api`:
   `PUBLIC_URL=https://<dominio de api>` y `CORS_ORIGINS=https://<dominio de web>`.
4. **Variables**: las de 2.3 (columna demo). Los secretos se generan igual (`openssl rand -hex 32`), aunque sea una
   demo. Si no creás `ocpp`, dejá igual `OCPP_GATEWAY_URL` e `INTERNAL_API_KEY`: los comandos a cargadores
   responden error, pero el resto funciona.
5. **Cuidar el crédito**: 1 réplica por servicio; en `web` (y en `ocpp` si no lo usás seguido) podés activar
   *Settings → Serverless* para que se duerma sin tráfico. No lo actives en `api`: la simulación de energía
   necesita que siga corriendo. El consumo se ve en *Usage*.
6. Probá: `https://<dominio de web>` con `admin@toborochi.bo` / `Demo2026!`. En la app móvil, un build de prueba
   con `EXPO_PUBLIC_API_URL=https://<dominio de api>/api/v1`.

Si se acaba el crédito, Railway detiene los servicios. Para volver a usarlos hay que pasar a un plan pago.

#### Pasar a un plan pago y crear produccion

1. Elegí el plan en *Account → Plans*. El proyecto, el entorno `demo` y sus datos siguen como estaban.
2. *Project Settings → Environments → New Environment* → nombre **`produccion`**, duplicando `demo`. Se copian los
   servicios y sus variables. La base y el volumen de `produccion` son **nuevos y vacíos**: los datos de la demo no
   pasan, y así debe ser.
3. En `produccion`, **cambiá todas las variables que vinieron de la demo**:
   - secretos nuevos: `JWT_ACCESS_SECRET`, `INTERNAL_API_KEY` (shared variable del entorno),
     `PAYMENT_WEBHOOK_SECRET` y `EXPO_ACCESS_TOKEN` si lo usás;
   - `PUBLIC_URL=https://api.<dominio>` y `CORS_ORIGINS=https://app.<dominio>`.
4. Verificá que `api` tenga su volumen en `/app/apps/api/uploads` en `produccion`. Si no lo tiene, agregalo (paso 4
   de 2.2).
5. Agregá `ocpp` si no estaba (los cargadores reales lo necesitan).
6. **Dominios**: `app.`, `api.` y `ocpp.<dominio>` en *Custom Domain* (paso 7 de 2.2) y los registros en el DNS.
7. Desplegá. Como el entorno no se llama `demo`, la API sólo aplica las migraciones: no se cargan datos de
   demostración.
8. Creá el superadministrador y el primer condominio (2.5) y activá los respaldos (2.4).
9. La app móvil de producción se compila con `EXPO_PUBLIC_API_URL=https://api.<dominio>/api/v1` (`eas.json`,
   perfil `production`).
10. La demo puede quedar en paralelo (ojo, suma consumo) o borrarse desde *Environments*.

## 3. Variables de entorno

| Variable | Servicio | Descripción |
|---|---|---|
| `DATABASE_URL` | api | Cadena de conexión PostgreSQL |
| `JWT_ACCESS_SECRET` | api | Secreto de firma de tokens (32+ bytes aleatorios) |
| `INTERNAL_API_KEY` | api, ocpp | Clave compartida API ↔ gateway |
| `OCPP_GATEWAY_URL` | api | URL interna del gateway (`http://ocpp:9000`) |
| `PUBLIC_URL` | api | URL pública de la API (enlaces de archivos) |
| `CORS_ORIGINS` | api | Orígenes permitidos del panel web |
| `STORAGE_DRIVER`, `S3_*` | api | Archivos en MinIO/S3 (o `local`) |
| `STORAGE_LOCAL_DIR` | api | Carpeta de archivos con `STORAGE_DRIVER=local` (por defecto `./uploads`) |
| `PORT` · `HOST` | api, ocpp, web | Puerto (3000 / 9000 / 80) y dirección de escucha de la API (por defecto `::`) |
| `API_UPSTREAM` | web | `host:puerto` de la API para el nginx del panel (por defecto `api:3000`) |
| `HEARTBEAT_INTERVAL` | ocpp | Latido sugerido a los cargadores, en segundos |
| `EXPO_ACCESS_TOKEN` | api | Token de Expo para enviar push |
| `PAYMENT_WEBHOOK_SECRET` | api | Secreto HMAC del webhook de pagos |
| `API_URL` | ocpp | URL de la API para el gateway |
| `EXPO_PUBLIC_API_URL` | mobile | URL pública de la API para la app |

## 4. Base de datos

- Migraciones versionadas en `apps/api/prisma/migrations`. El contenedor de la API ejecuta
  `prisma migrate deploy` al arrancar.
- Para cambiar el modelo: editar `schema.prisma` → `npm run db:migrate -- --name <cambio>` → commit.
  La CI falla si el esquema tiene cambios sin migración.
- Respaldo: `infra/backup.sh` en cron diario (retención 30 días). Probar la restauración una vez al mes:
  `gunzip -c respaldo.sql.gz | docker compose exec -T db psql -U condominio360 condominio360_restore`.

## 5. Conectar un cargador real (SMART CHARGE)

1. En el panel: **SMART CHARGE → Registrar cargador**, con el identificador OCPP (ej. `HAMACAS-CP01`),
   conectores y una contraseña OCPP.
2. En el cargador (app del fabricante o menú técnico): URL del servidor central
   `wss://ocpp.<dominio>/ocpp`, identificador `HAMACAS-CP01`, protocolo **OCPP 1.6J**, perfil de seguridad 1 o 2
   (Basic Auth con la contraseña registrada).
3. Verificar en el panel que el cargador pase a **Disponible** y hacer una carga de prueba con un residente.
4. Confirmar con el fabricante qué mensajes soporta el firmware (ReserveNow y SoC en MeterValues no son universales).

## 6. App móvil

```bash
cd apps/mobile
npm i -g eas-cli && eas login
eas init                      # crea el proyecto y el EAS_PROJECT_ID
eas build -p android --profile preview      # APK de prueba
eas build -p ios --profile production       # requiere cuenta Apple Developer
eas submit -p android|ios
```

Requisitos de tiendas: cuenta Apple Developer (USD 99/año), Google Play Console (USD 25 una vez), proyecto
Firebase para FCM (Android), política de privacidad publicada y capturas de pantalla.

### 6.1 App móvil: APK de prueba con avisos push

Guía completa, con controles en cada paso: [PASO-A-PASO-APK-FIREBASE.md](PASO-A-PASO-APK-FIREBASE.md).

1. **Expo**: `eas login` y `eas init` en `apps/mobile`. El projectId va en `EAS_PROJECT_ID` de
   `app.config.ts` (fijo: el token push lo necesita dentro del APK).
2. **Firebase**: proyecto `condominio360` → app Android `bo.arqplan.condominio360` → `google-services.json` en
   `apps/mobile/` (se versiona: no es secreto). La **clave de la cuenta de servicio** (secreta, fuera del repo) se
   sube a Expo con `eas credentials -p android` → *Google Service Account* → *FCM V1*.
3. **APK**: `eas build -p android --profile preview` (APK con la URL de la API demo; la primera vez, *Generate a
   new Android Keystore* → sí). Se instala desde el enlace o el QR de expo.dev.
4. **Probar**: iniciar sesión en el APK y aceptar el permiso (aparece una fila en `DeviceToken`), y desde la PC:
   ```powershell
   $env:API_URL="https://<api demo>/api/v1"; $env:EMAIL="residente@toborochi.bo"; $env:PASSWORD="Demo2026!"
   node scripts/push-test.mjs
   ```

Cómo funciona: la API envía por Expo Push con el **canal** de Android según `data.screen` (pagos, portería,
reservas, mantenimiento, carga, comunidad o avisos) y el `condominiumId` en `data`. Al tocar el aviso la app
abre la pantalla (`pushRoute` en `packages/shared/src/push.ts`); con la app abierta muestra el toast sin
banner duplicado. Al cerrar sesión la app llama a `DELETE /notifications/devices/:token`.

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| No aparece la fila en `DeviceToken` | Falta el projectId, el permiso fue negado o la app no llega a la API | `EAS_PROJECT_ID` en `app.config.ts`; permisos de la app; abrir `/api/v1/health` en el celular |
| Hay fila, pero no llega nada | Falta la clave FCM V1 en Expo, o la API no tiene salida a internet | `eas credentials`; cuenta de Railway verificada; logs de `api` («Push rechazado por Expo» / «Fallo de envío push») |
| `InvalidCredentials` en los logs | La clave FCM es de otro proyecto de Firebase | Generarla en el **mismo** proyecto del `google-services.json` y volver a subirla |
| `MismatchSenderId` | `google-services.json` de otro proyecto | Descargarlo del proyecto `condominio360` y recompilar |
| El build falla: `google-services.json` not found | El archivo no está en el repositorio | Commit de `apps/mobile/google-services.json` y recompilar |
| La app no ingresa | URL de API equivocada en el APK | `EXPO_PUBLIC_API_URL` del perfil `preview` en `eas.json`; recompilar |
| Al tocar el aviso no abre la pantalla | API sin redesplegar | Que Railway haya desplegado el último `main` |
| Cuadrado blanco en la barra | Ícono a color | `node scripts/gen-notification-icon.mjs` |
| Con Expo Go no llega nada | Expo Go no recibe push remotos en Android | Probar siempre con el APK |

## 7. Observabilidad

- `GET /api/v1/health` (API) y `GET /health` (gateway) para el monitoreo de disponibilidad.
- Recomendado: Sentry en API, web y móvil; Uptime Kuma o similar para alertas.
