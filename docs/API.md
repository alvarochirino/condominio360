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
| GET | `/units` · `/units/mine` · `/units/:id` | personal / residente | Unidades con saldo; `GET /units` agrega `inMora` (debe períodos anteriores al activo) |
| POST | `/units` · `/units/:id/residents` | administración | Alta de unidad y vinculación de residentes |
| GET | `/finance/charges` · `/finance/payments` | todos (filtrado) | Cargos y pagos |
| POST | `/finance/charges` · `/finance/charges/emit-monthly` | finanzas | Cargo manual / emisión de expensas (`budgetCents` opcional actualiza el presupuesto; prorrateo exacto por coeficiente) |
| POST | `/finance/charges/extraordinary` | finanzas | Cuota extraordinaria `{concept, totalCents}` prorrateada por coeficiente entre todas las unidades (suma exacta) |
| GET | `/finance/summary` | finanzas | Período activo (último emitido): emitido, cobrado, por cobrar, mora, pagos por conciliar, cargos por concepto y últimos 14 movimientos |
| POST | `/finance/payments/reconcile` | finanzas | Concilia (confirma) los pagos pendientes indicados `{ids}` |
| GET | `/finance/statement/:unitId` | dueño de la unidad / personal | Estado de cuenta |
| POST | `/finance/payments` | residente / finanzas | Informar pago: QR, transferencia, billetera electrónica (`EWALLET`); efectivo/tarjeta sólo personal |
| POST | `/finance/payments/:id/confirm` · `/reject` | finanzas | Confirmación con imputación automática |
| POST | `/finance/webhooks/:provider` | firma HMAC | Confirmación automática de pagos QR |
| GET/POST | `/common-areas` | todos / administración | Áreas comunes con reglamento (`rules`), garantía (`depositCents`), turnos (`slots`) y cupo por turno (`maxPerSlot`) |
| GET/POST | `/reservations` · PATCH `/reservations/:id/status` · POST `/:id/cancel` | — | Reservas. La administración reserva a nombre de una unidad (`unitId`) y queda aprobada. Cancelar con menos de 24 h aplica 50 % de penalización (`penaltyCents`) |
| GET/POST | `/access/passes` · POST `/access/passes/:id/revoke` | residente / administración | Pases QR con tipo (`kind`: VISIT, DELIVERY, PROVIDER, MOVING) |
| POST | `/access/validate` · GET `/access/logs` | guardia / administración | Validación en portería (ingreso y salida) y bitácora |
| GET | `/access/visits` | guardia / administración | Registro de visitas: estado autorizada / dentro / salió según la bitácora |
| GET/POST | `/parcels` · POST `/parcels/:id/deliver` | guardia / residente | Paquetería (`deliveredTo` opcional al entregar) |
| GET/POST/PATCH | `/maintenance/tickets` | todos (filtrados por unidad para residentes) | Tickets y órdenes de trabajo. Administración crea órdenes vinculadas a activos; cerrarlas actualiza el mantenimiento del activo |
| GET | `/maintenance/assets` | ORG_ADMIN, ADMINISTRADOR, TECNICO, CONTADOR | Inventario por condominio, ubicación, estado y próxima fecha de mantenimiento |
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
| GET/PUT | `/smartcharge/policy` | personal / ORG_ADMIN, ADMINISTRADOR | Tarifa EV, duración máxima, tolerancia de reserva, ocupación, sesiones máximas por unidad y parámetros EMS |
| POST | `/smartcharge/chargers/:id/fault` · `/repair` | ORG_ADMIN, ADMINISTRADOR, TECNICO | Falla manual / reparación; la falla abre una OT sobre el activo del cargador |
| GET/PUT | `/smartcharge/tariff` | Tarifa vigente (general y horario solar) |
| GET/POST/PUT | `/smartcharge/packs` · POST `/packs/:id/buy` | Packs prepagados y compra |
| GET | `/smartcharge/wallet` | Bolsa de kWh y movimientos |
| POST | `/smartcharge/estimate` | Energía, tiempo y costo estimados |
| GET/POST | `/smartcharge/reservations` · POST `/:id/cancel` | Reservas de cargador |
| GET | `/smartcharge/sessions` · `/sessions/:id` | Sesiones de carga |
| POST | `/smartcharge/sessions/start` · `/sessions/:id/stop` | Inicio y detención remota |

El inicio asistido por administración acepta `unitId`, `vehicleLabel`, `batteryKwh`, `startSoc`, `targetSoc` y `priority`. La duración máxima y las sesiones por unidad se validan en la API; las reservas vencen al terminar la tolerancia y la ocupación se factura al liberar el conector. `evMaxKw` y `allocation` quedan guardados para la integración EMS de la fase 4.

## Tiempo real

Socket.IO en el namespace `/realtime` con `auth: { token }`. Eventos: `charger.status`, `session.updated`,
`access.validated`, `parcel.received`, `payment.updated`, `notification.new`.

## Internos (sólo gateway OCPP, `X-Internal-Key`)

`/internal/ocpp/authenticate`, `boot`, `heartbeat`, `status`, `authorize`, `transaction-started`,
`meter-values`, `transaction-stopped`, `disconnected`. Del lado del gateway: `POST /commands/remote-start`,
`remote-stop`, `reset`, `change-availability`, `reserve-now`, `cancel-reservation`, `unlock`.
