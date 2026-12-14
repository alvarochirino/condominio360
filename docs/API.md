# API CONDOMINIO 360 — referencia rápida

Base: `/api/v1`. Autenticación `Authorization: Bearer <accessToken>`. Condominio activo: cabecera
`X-Condominium-Id` (opcional si el usuario pertenece a un solo condominio). Importes en **centavos de Bs**,
energía en **Wh**, fechas ISO-8601. La especificación OpenAPI completa está en `/docs` (Swagger UI) y `/docs-json`.

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| POST | `/auth/login` | público | Inicia sesión → tokens + perfil con membresías |
| POST | `/auth/refresh` | público | Renueva tokens (rotación del refresh token) |
| POST | `/auth/logout` | público | Revoca el refresh token |
| GET | `/auth/me` | autenticado | Perfil, condominios, roles, módulos y unidades |
| GET | `/condominiums` · `/condominiums/current` | autenticado | Condominios accesibles / activo |
| PATCH | `/condominiums/current/modules` | administración | Activa o desactiva SMART_CHARGE / SMART_ENERGY |
| PATCH | `/condominiums/current/settings` | administración | Presupuesto, vencimiento, mora, emisión automática |
| GET/POST | `/users` | administración | Personal del condominio y alta con contraseña temporal |
| GET | `/units` · `/units/mine` · `/units/:id` | personal / residente | Unidades con saldo |
| POST | `/units` · `/units/:id/residents` | administración | Alta de unidad y vinculación de residentes |
| GET | `/finance/charges` · `/finance/payments` | todos (filtrado) | Cargos y pagos |
| POST | `/finance/charges` · `/finance/charges/emit-monthly` | finanzas | Cargo manual / emisión de expensas |
| GET | `/finance/statement/:unitId` | dueño de la unidad / personal | Estado de cuenta |
| POST | `/finance/payments` | residente / finanzas | Informar pago (efectivo/tarjeta sólo personal) |
| POST | `/finance/payments/:id/confirm` · `/reject` | finanzas | Confirmación con imputación automática |
| POST | `/finance/webhooks/:provider` | firma HMAC | Confirmación automática de pagos QR |
| GET/POST | `/common-areas` | todos / administración | Áreas comunes |
| GET/POST | `/reservations` · PATCH `/reservations/:id/status` · POST `/:id/cancel` | — | Reservas |
| GET/POST | `/access/passes` · POST `/access/passes/:id/revoke` | residente | Pases QR |
| POST | `/access/validate` · GET `/access/logs` | guardia | Validación en portería y bitácora |
| GET/POST | `/parcels` · POST `/parcels/:id/deliver` | guardia / residente | Paquetería |
| GET/POST/PATCH | `/maintenance/tickets` | todos | Tickets y órdenes de trabajo |
| GET/POST/PATCH/DELETE | `/announcements` · POST `/:id/interest` | administración / residente | Carrusel |
| GET | `/notifications` · POST `/:id/read` · POST `/devices` | autenticado | Bandeja y token push |
| POST · GET | `/files` · `/files/:id` | autenticado / público por id | Imágenes y comprobantes |
| GET | `/dashboard/summary` · `/audit` | personal | Indicadores (incluye cargadores en falla) y auditoría |
| GET | `/dashboard/feed` | personal | Novedades del día: auditoría + avisos al personal + sesiones EV |
| GET | `/energy/live` | personal | Energía del día (curva cada 15 min, ahora y acumulados). EV real; FV, BESS, red y consumo de un proveedor **simulado** hasta la fase 4 |

## SMART CHARGE (requiere el módulo activo)

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/smartcharge/chargers` | Cargadores y conectores con estado en vivo / alta |
| POST | `/smartcharge/chargers/:id/command` | `RESET`, `ENABLE`, `DISABLE` |
| GET/PUT | `/smartcharge/tariff` | Tarifa vigente (general y horario solar) |
| GET/POST/PUT | `/smartcharge/packs` · POST `/packs/:id/buy` | Packs prepagados y compra |
| GET | `/smartcharge/wallet` | Bolsa de kWh y movimientos |
| POST | `/smartcharge/estimate` | Energía, tiempo y costo estimados |
| GET/POST | `/smartcharge/reservations` · POST `/:id/cancel` | Reservas de cargador |
| GET | `/smartcharge/sessions` · `/sessions/:id` | Sesiones de carga |
| POST | `/smartcharge/sessions/start` · `/sessions/:id/stop` | Inicio y detención remota |

## Tiempo real

Socket.IO en el namespace `/realtime` con `auth: { token }`. Eventos: `charger.status`, `session.updated`,
`access.validated`, `parcel.received`, `payment.updated`, `notification.new`.

## Internos (sólo gateway OCPP, `X-Internal-Key`)

`/internal/ocpp/authenticate`, `boot`, `heartbeat`, `status`, `authorize`, `transaction-started`,
`meter-values`, `transaction-stopped`, `disconnected`. Del lado del gateway: `POST /commands/remote-start`,
`remote-stop`, `reset`, `change-availability`, `reserve-now`, `cancel-reservation`, `unlock`.
