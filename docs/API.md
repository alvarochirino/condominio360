# API CONDOMINIO 360 — referencia rápida

Base: `/api/v1`. Autenticación `Authorization: Bearer <accessToken>`. Condominio activo: cabecera
`X-Condominium-Id` (opcional si el usuario pertenece a un solo condominio). Importes en **centavos de Bs**,
energía en **Wh**, fechas ISO-8601. La especificación OpenAPI completa está en `/docs` (Swagger UI) y `/docs-json`.

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| POST | `/auth/login` | público | Inicia sesión → tokens + perfil con membresías |
| POST | `/auth/refresh` | público | Renueva tokens (rotación del refresh token) |
| POST | `/auth/logout` | público | Revoca el refresh token |
| POST | `/auth/change-password` | autenticado | Cambio de contraseña (revoca las sesiones abiertas) |
| GET | `/auth/me` | autenticado | Perfil, condominios, roles, módulos y unidades |
| GET | `/condominiums` · `/condominiums/current` | autenticado | Condominios accesibles / activo |
| PATCH | `/condominiums/current/modules` | administración | Activa o desactiva un módulo del condominio activo |
| PATCH | `/condominiums/current/settings` | administración | Presupuesto, vencimiento, mora, emisión automática |
| GET/POST | `/users` · PATCH `/users/memberships/:id` | administración | Personal del condominio, alta con contraseña temporal y habilitar/deshabilitar membresía |
| GET/POST | `/organizations` · POST `/condominiums` | SUPER_ADMIN / ORG_ADMIN | Organizaciones y alta de condominios |
| GET | `/units` · `/units/mine` · `/units/:id` | personal / residente | Unidades con saldo; `GET /units` agrega `inMora` (debe períodos anteriores al activo) |
| POST | `/units` · `/units/:id/residents` · `/units/:id/residents/:residentId/end` | administración | Alta de unidad, vinculación y baja de residentes |
| GET | `/finance/charges` · `/finance/payments` | todos (filtrado) | Cargos y pagos |
| POST | `/finance/charges` · `/finance/charges/emit-monthly` | finanzas | Cargo manual / emisión de expensas (`budgetCents` opcional actualiza el presupuesto; prorrateo exacto por coeficiente) |
| POST | `/finance/charges/extraordinary` | finanzas | Cuota extraordinaria `{concept, totalCents}` prorrateada por coeficiente entre todas las unidades (suma exacta) |
| GET | `/finance/summary` | finanzas | Período activo (último emitido): emitido, cobrado, por cobrar, mora, pagos por conciliar, cargos por concepto y últimos 14 movimientos |
| POST | `/finance/payments/reconcile` | finanzas | Concilia (confirma) los pagos pendientes indicados `{ids}` |
| GET | `/finance/statement/:unitId` | dueño de la unidad / personal | Estado de cuenta |
| POST | `/finance/payments` | residente / finanzas | Informar pago: QR, transferencia, billetera electrónica (`EWALLET`); efectivo/tarjeta sólo personal |
| POST | `/finance/payments/checkout` · `/finance/payments/:id/check` | residente | Pago en línea con el proveedor (**simulado**): QR, tarjeta, transferencia o billetera; `check` consulta el estado |
| POST | `/finance/payments/:id/confirm` · `/reject` | finanzas | Confirmación con imputación automática |
| POST | `/finance/webhooks/:provider` | firma HMAC | Confirmación automática de pagos QR |
| GET | `/common-areas/:id/booked?date` | autenticado | Turnos ocupados de un área en un día |
| PATCH | `/common-areas/:id` | administración | Edición parcial del área |
| GET/POST | `/common-areas` | todos / administración | Áreas comunes con reglamento (`rules`), garantía (`depositCents`), turnos (`slots`) y cupo por turno (`maxPerSlot`) |
| GET/POST | `/reservations` · PATCH `/reservations/:id/status` · POST `/:id/cancel` | — | Reservas. La administración reserva a nombre de una unidad (`unitId`) y queda aprobada. Cancelar con menos de 24 h aplica 50 % de penalización (`penaltyCents`) |
| GET/POST | `/access/passes` · POST `/access/passes/:id/revoke` | residente / administración | Pases QR con tipo (`kind`: VISIT, DELIVERY, PROVIDER, MOVING) |
| POST | `/access/validate` · GET `/access/logs` | guardia / administración | Validación en portería (ingreso y salida) y bitácora |
| GET | `/access/visits` | guardia / administración | Registro de visitas: estado autorizada / dentro / salió según la bitácora |
| GET/POST | `/parcels` · POST `/parcels/:id/deliver` | guardia / residente | Paquetería (`deliveredTo` opcional al entregar) |
| POST | `/parcels/:id/pickup` | residente | Aviso «paso a retirar» a portería |
| GET/POST/PATCH | `/maintenance/tickets` | todos (filtrados por unidad para residentes) | Tickets y órdenes de trabajo. Administración crea órdenes vinculadas a activos; cerrarlas actualiza el mantenimiento del activo |
| GET | `/maintenance/assets` | ORG_ADMIN, ADMINISTRADOR, TECNICO, CONTADOR | Inventario por condominio, ubicación, estado y próxima fecha de mantenimiento |
| GET/POST/PATCH/DELETE | `/announcements` · POST `/:id/interest` | administración / residente | Carrusel |
| GET | `/notifications` · POST `/:id/read` · `/read-all` · `/devices` | autenticado | Bandeja, marcar leídas y token push |
| GET/PUT | `/notifications/preferences` | autenticado | Preferencias de aviso por categoría |
| GET/POST/PATCH/DELETE | `/agenda` · POST `/agenda/:id/going` | todos / administración | Agenda del condominio y «voy» |
| GET/POST/PATCH | `/services` · `/services/requests` · PATCH `/requests/:id` · POST `/requests/:id/rate` | residente / administración | Servicios a domicilio: catálogo, solicitudes, confirmación y calificación |
| GET | `/security/cameras` · POST `/security/cameras/:key/view` | residente / personal | Cámaras (proveedor **simulado**); cada vista se audita |
| GET/POST | `/security/incidents` · POST `/incidents/:id/attend` | residente / guardia | Reportes de seguridad y atención por portería |
| POST · GET | `/files` · `/files/:id` | autenticado / público por id | Imágenes y comprobantes |
| GET | `/dashboard/summary` · `/audit` | personal | Indicadores (incluye cargadores en falla) y auditoría |
| GET | `/dashboard/feed` | personal | Novedades del día: auditoría + avisos al personal + sesiones EV |
| GET | `/energy/live` | personal | Energía del día: lecturas cada 5 min + intervalo en curso, balance instantáneo (incluye `evAvailableW` y `shedW`), acumulados y sitio. EV real; FV, BESS, red y consumo del proveedor **simulado** |
| GET | `/energy/curve?date` · `/energy/totals?date` | personal | Curva y acumulados de un día (`aaaa-mm-dd`, hora de La Paz) |
| GET/PUT | `/energy/rules` | personal / ORG_ADMIN, ADMINISTRADOR, TECNICO | Reglas de despacho: `mode` (solar, tarifa, respaldo), `reservePct` 5–90, `gridKw`, `gridCentsPerKwh`, `evFromBess`, `exportSurplus`. Requiere SMART_ENERGY |
| GET | `/energy/assets` | personal | Integración de equipos (protocolo previsto y estado). Requiere SMART_ENERGY |
| POST | `/energy/outage` | ORG_ADMIN, ADMINISTRADOR | Simular corte `{active: true}` o restablecer la red `{active: false}`; suspende o reanuda la carga EV con SetChargingProfile |
| GET | `/analytics/condominium` | personal | Indicadores: administración, energía, movilidad y operaciones, más `trends` (cobranza 6 meses, facturado por concepto, energía 7 días, EV y accesos 14 días, órdenes por estado y prioridad). Requiere ANALYTICS |
| GET | `/analytics/organization` | ORG_ADMIN, SUPER_ADMIN | Comparación entre condominios de la organización |
| GET | `/platform/condominiums` | ORG_ADMIN, SUPER_ADMIN | Condominios de la organización con paquete, módulos e infraestructura |
| PUT | `/platform/condominiums/:id/modules/:key` | ORG_ADMIN, SUPER_ADMIN | Activa o desactiva un módulo `{enabled}`; 409 sin infraestructura (Energía sin FV, Movilidad EV sin cargadores) |
| GET | `/platform/audit?limit` | ORG_ADMIN, SUPER_ADMIN | Auditoría de la organización `{total, items}` |

## Verde Toborochi y Rincón de los velatacuses

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| GET | `/green` | autenticado | Captura **estimada** (no es crédito de carbono verificado), por área, por mes y solar evitado |
| GET | `/green/trees/:id` | autenticado | Ficha del árbol con mediciones y bitácora |
| POST | `/green/trees/:id/adopt` · `/care` · `/measure` · `/photo` | residente con velatacú registrado | Adopción, cuidados (regar una vez por día), altura y foto |
| GET/PUT | `/green/species` | personal / administración | Factores de captura por especie (de ejemplo, configurables) |
| GET/POST/PATCH | `/green/admin/trees` | administración | Alta, edición y baja de árboles |
| GET/POST/DELETE | `/kids/profiles` | residente | Velatacuses con consentimiento del adulto (`consent: true`, 6–17 años); DELETE revoca |
| GET | `/kids` · PUT `/kids/mode` | residente con consentimiento | Inicio del Rincón (el quiz llega sin respuesta) y modo velatacusitos/grandes (valores `changuito`/`joven`) |
| POST | `/kids/quiz/:id/answer` · `/kids/award` | residente con consentimiento | Respuesta validada en el servidor y puntos por video, basura y memoria |
| GET/POST/PATCH | `/kids/content` | administración | Videos, preguntas, normas, principios (`PRINCIPIO`) y videos del canal (`CANAL`: YouTube, Vimeo o MP4) |
| POST | `/kids/principios/:id/answer` | residente con consentimiento | «Guardianes del monte»: respuesta validada en el servidor, 10 puntos por situación y bonus de estación |
| GET/POST/PATCH | `/green/eco/actions` | autenticado / administración | Catálogo de acciones EcoResidente (puntos y kg CO₂ de ejemplo) |
| GET/POST/PATCH/DELETE | `/green/eco/logs` · POST `/logs/:id/review` | residente / administración | Registro de acciones con foto opcional; administración aprueba o rechaza las pendientes |
| GET | `/green/eco/summary` · PUT `/green/eco/ranking` | residente | Impacto, retos y ranking (participación voluntaria) |
| GET/POST/PATCH | `/green/eco/challenges` | administración | Retos del mes |

Archivos: `POST /files` acepta MP4 (hasta 50 MB, sólo administración) y `GET /files/:id` responde `Range` con 206.

## Mascotas (requiere el módulo PETS)

| Método | Ruta | Roles | Descripción |
|---|---|---|---|
| GET | `/pets/home` · `/pets` | residente | Inicio (mascotas, próximas vacunas y dosis, reservas, consejo del día) y listado de la unidad |
| POST/PATCH | `/pets` · `/pets/:id` · POST `/pets/:id/photo` | residente | Alta y edición de mascotas de su unidad |
| GET | `/pets/:id/card` | dueño o administración | Carnet: vacunas con estado, tratamientos y dosis |
| POST/DELETE | `/pets/:id/vaccinations` · `/pets/vaccinations/:id` | dueño | Vacunas (recordatorio diario 08:00) |
| POST | `/pets/:id/treatments` · `/pets/treatments/:id/close` · `/pets/doses/:id` | dueño | Tratamientos con dosis programadas y marcado de dosis |
| GET | `/pets/services` · `/pets/vets` · `/pets/tips` · POST `/pets/tips/:id/read` | residente | Catálogo de servicios, veterinarias de contacto y consejos |
| GET/POST | `/pets/bookings` · POST `/:id/cancel` · `/:id/rate` | residente | Paseo, baño, hospedaje, etc.; se cobra en expensas al finalizar o en el momento (`PAGO_AHORA`) |
| GET | `/pets/basic?unitId` | GUARDIA | Datos básicos de las mascotas de una unidad |
| GET · PATCH | `/pets/admin` · `/pets/bookings/:id` | administración | Registro del condominio y flujo de reservas |
| GET/POST/PATCH | `/pets/admin/services` · `/admin/tips` · `/admin/vets` (DELETE vets) · PUT `/pets/rules` | administración | Catálogo, consejos, veterinarias y normas |

Módulos: COMMUNITY (reservas), PAY (finanzas), ACCESS (accesos y paquetería), FACILITY (mantenimiento), ANALYTICS,
SMART_ENERGY, SMART_CHARGE y PETS. Con el módulo desactivado, sus rutas responden 403.

## SMART CHARGE (requiere el módulo activo)

| Método | Ruta | Descripción |
|---|---|---|
| GET/POST | `/smartcharge/chargers` | Cargadores y conectores con estado en vivo / alta |
| GET | `/smartcharge/vehicles` · `/smartcharge/connectors/:id/booked` | Vehículos de la unidad y turnos ocupados de un conector |
| PATCH | `/smartcharge/sessions/:id` | Ajuste de una sesión activa (prioridad / objetivo) |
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

El inicio asistido por administración acepta `unitId`, `vehicleLabel`, `batteryKwh`, `startSoc`, `targetSoc` y `priority`. La duración máxima y las sesiones por unidad se validan en la API; las reservas vencen al terminar la tolerancia y la ocupación se factura al liberar el conector. `evMaxKw` y `allocation` los usa el EMS: el margen disponible se reparte entre las sesiones activas y se envía a cada cargador con `SetChargingProfile`.

## Tiempo real

Socket.IO en el namespace `/realtime` con `auth: { token }`. Eventos: `charger.status`, `session.updated`,
`access.validated`, `parcel.received`, `payment.updated`, `notification.new`.

## Internos (sólo gateway OCPP, `X-Internal-Key`)

`/internal/ocpp/authenticate`, `boot`, `heartbeat`, `status`, `authorize`, `transaction-started`,
`meter-values`, `transaction-stopped`, `disconnected`. Del lado del gateway: `POST /commands/remote-start`,
`remote-stop`, `reset`, `change-availability`, `reserve-now`, `cancel-reservation`, `unlock`, `set-charging-profile`.
