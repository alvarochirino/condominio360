# Despliegue de CONDOMINIO 360

## 1. Producción mínima recomendada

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

## 2. Variables de entorno

| Variable | Servicio | Descripción |
|---|---|---|
| `DATABASE_URL` | api | Cadena de conexión PostgreSQL |
| `JWT_ACCESS_SECRET` | api | Secreto de firma de tokens (32+ bytes aleatorios) |
| `INTERNAL_API_KEY` | api, ocpp | Clave compartida API ↔ gateway |
| `OCPP_GATEWAY_URL` | api | URL interna del gateway (`http://ocpp:9000`) |
| `PUBLIC_URL` | api | URL pública de la API (enlaces de archivos) |
| `CORS_ORIGINS` | api | Orígenes permitidos del panel web |
| `STORAGE_DRIVER`, `S3_*` | api | Archivos en MinIO/S3 (o `local`) |
| `EXPO_ACCESS_TOKEN` | api | Token de Expo para enviar push |
| `PAYMENT_WEBHOOK_SECRET` | api | Secreto HMAC del webhook de pagos |
| `API_URL` | ocpp | URL de la API para el gateway |
| `EXPO_PUBLIC_API_URL` | mobile | URL pública de la API para la app |

## 3. Base de datos

- Migraciones versionadas en `apps/api/prisma/migrations`. El contenedor de la API ejecuta
  `prisma migrate deploy` al arrancar.
- Para cambiar el modelo: editar `schema.prisma` → `npm run db:migrate -- --name <cambio>` → commit.
  La CI falla si el esquema tiene cambios sin migración.
- Respaldo: `infra/backup.sh` en cron diario (retención 30 días). Probar la restauración una vez al mes:
  `gunzip -c respaldo.sql.gz | docker compose exec -T db psql -U condominio360 condominio360_restore`.

## 4. Conectar un cargador real (SMART CHARGE)

1. En el panel: **SMART CHARGE → Registrar cargador**, con el identificador OCPP (ej. `HAMACAS-CP01`),
   conectores y una contraseña OCPP.
2. En el cargador (app del fabricante o menú técnico): URL del servidor central
   `wss://ocpp.<dominio>/ocpp`, identificador `HAMACAS-CP01`, protocolo **OCPP 1.6J**, perfil de seguridad 1 o 2
   (Basic Auth con la contraseña registrada).
3. Verificar en el panel que el cargador pase a **Disponible** y hacer una carga de prueba con un residente.
4. Confirmar con el fabricante qué mensajes soporta el firmware (ReserveNow y SoC en MeterValues no son universales).

## 5. App móvil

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

## 6. Observabilidad

- `GET /api/v1/health` (API) y `GET /health` (gateway) para el monitoreo de disponibilidad.
- Recomendado: Sentry en API, web y móvil; Uptime Kuma o similar para alertas.
