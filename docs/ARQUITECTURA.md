# CONDOMINIO 360 — Revisión de arquitectura de software

**Versión:** 1.0 · **Fecha:** 14-12-2026 · **Producto:** CONDOMINIO 360 + módulo SMART CHARGE
**Responsable:** ARQPLAN Internacional / ARQPLAN SOLAR · **Repositorio:** `condominio360`

> Este documento fija cómo se desglosa el sistema en componentes desplegables, cómo se conectan y qué
> decisiones técnicas se tomaron. Es la base sobre la que está construido el código del repositorio.
> Las decisiones relevantes se registran como ADR (Architecture Decision Records) en `docs/adr/`.

---

## 1. Visión del sistema

CONDOMINIO 360 es una plataforma SaaS **multi-organización** para administrar condominios, edificios y
urbanizaciones. El núcleo cubre la vida cotidiana del condominio (copropietarios, expensas, pagos,
reservas, accesos, paquetería, mantenimiento y comunicación). Sobre ese núcleo se activa, por condominio,
el **módulo extra SMART CHARGE**: cargadores de vehículos eléctricos, reservas de carga, sesiones,
tarifas, bolsas prepagadas de kWh y cobro integrado a la cuenta del copropietario.

El sistema tiene **tres superficies de usuario** y **dos servicios de servidor**:

| # | Componente | Carpeta | Usuarios | Tecnología |
|---|---|---|---|---|
| 1 | **API central** (sistema web – backend) | `apps/api` | Todas las apps | NestJS 11 · TypeScript · Prisma 6 |
| 2 | **Base de datos** | `apps/api/prisma` | API | PostgreSQL 16 |
| 3 | **Gateway OCPP** (SMART CHARGE) | `apps/ocpp-gateway` | Cargadores EV | Node.js · OCPP 1.6J sobre WebSocket |
| 4 | **Panel web de administración** (sistema web – frontend) | `apps/web-admin` | Administración, contador, directorio | React 19 · Vite · TanStack Query |
| 5 | **App móvil** (app de usuario + app de guardia) | `apps/mobile` | Copropietarios, inquilinos, guardias | Expo SDK 54 · React Native · Expo Router |
| — | **Paquete compartido** | `packages/shared` | Web, móvil, API | Tipos, enums, validaciones Zod, cliente HTTP |

```mermaid
flowchart LR
  subgraph Usuarios
    R[Copropietario<br/>App móvil – perfil Residente]
    G[Guardia<br/>App móvil – perfil Guardia]
    A[Administración<br/>Panel web]
  end
  subgraph Plataforma["Servidor CONDOMINIO 360"]
    API[API central NestJS<br/>REST + WebSocket /realtime]
    DB[(PostgreSQL 16)]
    FS[(Almacenamiento S3/MinIO<br/>fotos, comprobantes)]
    OCPP[Gateway OCPP 1.6J]
  end
  subgraph Externos
    CH[Cargadores EV<br/>OCPP 1.6J]
    PUSH[Expo Push / FCM / APNs]
    PAY[Pasarela QR / banco]
  end
  R -- HTTPS JSON + JWT --> API
  G -- HTTPS JSON + JWT --> API
  A -- HTTPS JSON + JWT --> API
  API -- Prisma --> DB
  API -- S3 API --> FS
  API -- notificaciones --> PUSH
  PAY -- webhook firmado --> API
  CH -- wss:// OCPP --> OCPP
  OCPP -- HTTP interno + clave de servicio --> API
  API -- comandos remotos HTTP interno --> OCPP
```

---

## 2. Principios de arquitectura

1. **Monolito modular en el backend.** Una sola API con módulos de dominio bien separados (NestJS
   modules). Se despliega como un servicio; cada módulo puede extraerse a microservicio si la carga lo
   exige. Para el volumen esperado (decenas de condominios, miles de unidades) es la opción de menor
   costo operativo.
2. **El protocolo de hardware queda fuera de la API.** Los cargadores mantienen conexiones WebSocket
   persistentes y un protocolo propio (OCPP). Ese tráfico vive en un servicio separado (`ocpp-gateway`)
   para que un reinicio de la API no desconecte cargadores y para poder escalar cada uno por separado.
3. **Multi-tenencia por fila.** Toda tabla de negocio lleva `condominiumId`; la API resuelve el condominio
   activo a partir de la membresía del usuario y nunca acepta datos de otro condominio.
4. **Módulos activables.** Cada condominio tiene una lista de módulos habilitados (`CORE`, `SMART_CHARGE`,
   `SMART_ENERGY`). La API bloquea los endpoints de un módulo desactivado y las apps ocultan su menú.
5. **Contrato único.** Enums, tipos y validaciones viven en `packages/shared` y los consumen la web y la
   app móvil; la API publica además su contrato OpenAPI en `/docs`.
6. **Dinero en enteros.** Los importes se guardan en **centavos de boliviano** (`Int`) y la energía en
   **Wh** (`Int`) para evitar errores de redondeo.
7. **Auditoría por defecto.** Las operaciones que mueven dinero, energía o accesos dejan registro en
   `AuditLog`.

---

## 3. Sistema WEB

### 3.1 Backend — API central (`apps/api`)

**Stack:** Node.js 22 · NestJS 11 · Prisma ORM 6 · PostgreSQL 16 · JWT (access 15 min + refresh 30 días)
· bcrypt · class-validator · Swagger/OpenAPI · Socket.IO (tiempo real) · `@nestjs/schedule` (tareas
programadas) · Expo Server SDK (push).

**Capas por módulo**

```
controller  →  valida entrada (DTO), aplica guards (JWT, rol, módulo activo)
service     →  reglas de negocio, transacciones Prisma
prisma      →  acceso a datos (PrismaService único)
events      →  emite eventos de dominio → realtime / notificaciones / auditoría
```

**Módulos de dominio**

| Módulo | Responsabilidad | Endpoints principales (`/api/v1`) |
|---|---|---|
| `auth` | Login, refresh, perfil, cambio de contraseña | `POST /auth/login`, `POST /auth/refresh`, `GET /auth/me` |
| `organizations` | Empresas administradoras (multi-organización) | `GET/POST /organizations` |
| `condominiums` | Condominios, módulos activos, configuración (tarifas, recargo por mora) | `GET /condominiums`, `PATCH /condominiums/:id/modules` |
| `users` | Usuarios y membresías con rol por condominio | `GET/POST /users`, `POST /users/:id/memberships` |
| `units` | Unidades, coeficientes, copropietarios e inquilinos | `GET/POST /units`, `POST /units/:id/residents` |
| `finance` | Cargos (expensas, extraordinarias, multas, carga EV), pagos, conciliación, estado de cuenta | `POST /finance/charges/emit-monthly`, `GET /finance/statement/:unitId`, `POST /finance/payments`, `POST /finance/payments/:id/confirm` |
| `reservations` | Áreas comunes, disponibilidad, reservas, aprobación | `GET /common-areas`, `POST /reservations` |
| `access` | Pases QR de visita, validación por guardia, bitácora de ingreso/salida | `POST /access/passes`, `POST /access/validate`, `GET /access/logs` |
| `parcels` | Paquetería y delivery: registro en portería y entrega | `POST /parcels`, `POST /parcels/:id/deliver` |
| `maintenance` | Tickets/órdenes de trabajo, activos | `GET/POST /maintenance/tickets` |
| `announcements` | Publicaciones del carrusel de portada (alquileres, obras, eventos, pagos) | `GET/POST/PATCH /announcements` |
| `notifications` | Bandeja in-app, registro de dispositivos, envío push | `GET /notifications`, `POST /notifications/devices` |
| `files` | Subida de imágenes y comprobantes (S3/MinIO o disco local en desarrollo) | `POST /files` |
| `audit` | Consulta de auditoría | `GET /audit` |
| `dashboard` | Indicadores del condominio (mora, recaudación, ocupación, energía) | `GET /dashboard/summary` |
| **`smartcharge`** | **Módulo extra:** cargadores, conectores, tarifas, packs, billetera kWh, reservas de carga, sesiones, comandos remotos | `GET /smartcharge/chargers`, `POST /smartcharge/sessions/start`, `POST /smartcharge/reservations`, `POST /smartcharge/packs/:id/buy`, `GET /smartcharge/wallet` |
| `internal` | Endpoints sólo para el gateway OCPP (clave de servicio) | `POST /internal/ocpp/*` |

**Seguridad**

- JWT firmado (HS256 en desarrollo; se recomienda RS256 con rotación en producción).
- Guards encadenados: `JwtAuthGuard` → `CondominiumContextGuard` (cabecera `X-Condominium-Id`,
  verificada contra la membresía) → `RolesGuard` → `ModuleEnabledGuard`.
- Roles: `SUPER_ADMIN`, `ORG_ADMIN`, `ADMINISTRADOR`, `CONTADOR`, `GUARDIA`, `TECNICO`, `RESIDENTE`.
- Endpoints internos protegidos con `X-Internal-Key` (no expuestos en el balanceador público).
- Webhooks de pago verificados con firma HMAC.
- Rate limiting (`@nestjs/throttler`), `helmet`, CORS restringido a los dominios de la web.

**Tiempo real.** Namespace Socket.IO `/realtime` autenticado con el mismo JWT. Salas por condominio
(`condo:<id>`) y por usuario (`user:<id>`). Eventos: `charger.status`, `session.updated`,
`access.validated`, `parcel.received`, `notification.new`.

**Tareas programadas.** Emisión mensual de expensas (día configurable), marcado de mora y recargo,
expiración de pases QR y de reservas de carga no utilizadas.

### 3.2 Base de datos (`apps/api/prisma/schema.prisma`)

PostgreSQL 16, gestionada con migraciones Prisma versionadas. Modelo por dominios:

```mermaid
erDiagram
  Organization ||--o{ Condominium : administra
  Condominium ||--o{ CondominiumModule : activa
  Condominium ||--o{ Unit : contiene
  User ||--o{ Membership : tiene
  Condominium ||--o{ Membership : agrupa
  Unit ||--o{ UnitResident : habitan
  User ||--o{ UnitResident : es
  Unit ||--o{ Charge : adeuda
  Payment ||--o{ PaymentAllocation : imputa
  Charge ||--o{ PaymentAllocation : salda
  Condominium ||--o{ CommonArea : ofrece
  CommonArea ||--o{ Reservation : recibe
  Unit ||--o{ AccessPass : emite
  AccessPass ||--o{ AccessLog : registra
  Unit ||--o{ Parcel : recibe
  Condominium ||--o{ MaintenanceTicket : gestiona
  Condominium ||--o{ Announcement : publica
  Condominium ||--o{ Charger : instala
  Charger ||--o{ Connector : tiene
  Connector ||--o{ ChargeSession : realiza
  ChargeSession ||--o{ MeterValue : mide
  Connector ||--o{ ChargerReservation : reserva
  Unit ||--|| Wallet : posee
  Wallet ||--o{ WalletTransaction : mueve
  Condominium ||--o{ EnergyPack : vende
  Condominium ||--o{ Tariff : define
```

| Dominio | Tablas |
|---|---|
| Tenencia e identidad | `Organization`, `Condominium`, `CondominiumModule`, `User`, `Membership`, `RefreshToken`, `DeviceToken` |
| Unidades | `Unit`, `UnitResident` |
| Finanzas | `Charge`, `Payment`, `PaymentAllocation` |
| Convivencia | `CommonArea`, `Reservation`, `AccessPass`, `AccessLog`, `Parcel`, `MaintenanceTicket`, `Announcement` |
| Sistema | `Notification`, `AuditLog`, `FileObject` |
| SMART CHARGE | `Charger`, `Connector`, `Tariff`, `EnergyPack`, `Wallet`, `WalletTransaction`, `ChargerReservation`, `ChargeSession`, `MeterValue` |

**Reglas de integridad clave**

- Estado de cuenta = Σ cargos − Σ imputaciones de pagos confirmados; el saldo nunca se guarda como un
  número editable, se calcula.
- Una sesión de carga cerrada genera **o** un débito en la billetera de kWh **o** un `Charge` de tipo
  `EV_CHARGING` en la cuenta de la unidad, según el método elegido al iniciar.
- Un conector sólo puede tener una sesión activa (índice único parcial gestionado por la lógica de
  servicio + transacción).
- Índices en `(condominiumId, status)` y `(unitId, dueDate)` para las consultas del panel.

**Respaldos:** `pg_dump` diario con retención de 30 días y prueba de restauración mensual
(ver `docs/DESPLIEGUE.md`).

### 3.3 Frontend web — Panel de administración (`apps/web-admin`)

**Stack:** React 19 · Vite 7 · TypeScript · React Router 7 · TanStack Query 5 · CSS con variables de
diseño propias (identidad Santa Cruz: verde tropical, madera, hormigón claro, cielo abierto).

| Pantalla | Contenido |
|---|---|
| Inicio de sesión | Usuario + contraseña; selección de condominio si tiene varios |
| Tablero | Recaudación del mes, mora, reservas, tickets abiertos, energía EV entregada |
| Unidades | Lista, coeficientes, residentes, estado de cuenta por unidad |
| Finanzas | Emisión de expensas, cargos, pagos pendientes de confirmar, conciliación |
| Reservas | Áreas comunes y calendario de reservas, aprobación |
| Accesos | Pases activos y bitácora de portería |
| Paquetería | Paquetes recibidos y entregados |
| Mantenimiento | Tickets/OT con prioridad y estado |
| Publicaciones | Editor del carrusel de la app (tipo, título, texto, imagen, botón, avance) |
| **SMART CHARGE** | Cargadores y su estado en vivo, sesiones, tarifas, packs, billeteras (visible sólo si el módulo está activo) |
| Configuración | Módulos activos, usuarios y roles |

**Conexión con la API:** cliente HTTP de `packages/shared` (`createApiClient`) con renovación automática
del token, cabecera `X-Condominium-Id` y caché de TanStack Query; actualización en vivo por Socket.IO.

### 3.4 Conexiones del sistema web

| Origen → destino | Protocolo | Autenticación | Formato |
|---|---|---|---|
| Web / móvil → API | HTTPS REST `/api/v1` | Bearer JWT + `X-Condominium-Id` | JSON |
| Web / móvil → API tiempo real | WSS Socket.IO `/realtime` | JWT en el handshake | Eventos JSON |
| Cargador → Gateway | WSS `/ocpp/<chargePointId>` subprotocolo `ocpp1.6` | Basic Auth por cargador (perfil de seguridad 1/2) | OCPP-J |
| Gateway → API | HTTP interno `/api/v1/internal/ocpp/*` | `X-Internal-Key` | JSON |
| API → Gateway | HTTP interno `/commands/*` | `X-Internal-Key` | JSON |
| Pasarela de pago → API | HTTPS webhook `/api/v1/finance/webhooks/:provider` | Firma HMAC | JSON |
| API → Push | HTTPS Expo Push API | Token de acceso Expo | JSON |
| API → Archivos | S3 API (MinIO/AWS S3) o disco local | Clave de acceso | Binario |

### 3.5 Gateway OCPP — SMART CHARGE (`apps/ocpp-gateway`)

Servidor central OCPP 1.6J (biblioteca `ocpp-rpc`). Mensajes soportados:

- **Del cargador:** `BootNotification`, `Heartbeat`, `StatusNotification`, `Authorize`,
  `StartTransaction`, `MeterValues`, `StopTransaction`.
- **Hacia el cargador:** `RemoteStartTransaction`, `RemoteStopTransaction`, `ReserveNow`,
  `CancelReservation`, `ChangeAvailability`, `Reset`.

Flujo de una carga iniciada desde la app:

```mermaid
sequenceDiagram
  participant App as App móvil
  participant API
  participant GW as Gateway OCPP
  participant CP as Cargador
  App->>API: POST /smartcharge/sessions/start {connectorId, objetivo, método de pago}
  API->>API: valida módulo, saldo/billetera, conector libre; crea sesión PENDING
  API->>GW: POST /commands/remote-start {chargePointId, connector, idTag}
  GW->>CP: RemoteStartTransaction
  CP->>GW: StartTransaction (meterStart)
  GW->>API: POST /internal/ocpp/transaction-started
  API-->>App: realtime session.updated (ACTIVE)
  CP->>GW: MeterValues (Wh, W, SoC)
  GW->>API: POST /internal/ocpp/meter-values
  API-->>App: aviso al 80 %
  CP->>GW: StopTransaction (meterStop)
  GW->>API: POST /internal/ocpp/transaction-stopped
  API->>API: calcula kWh × tarifa → débito billetera o cargo en expensas
  API-->>App: push "Carga concluida"
```

Los cargadores Huawei FusionCharge, y cualquier otro equipo OCPP 1.6J, se conectan apuntando su URL de
servidor central a `wss://ocpp.<dominio>/ocpp/<chargePointId>`. **Los perfiles de seguridad y el soporte
de mensajes deben confirmarse por modelo y firmware antes de la instalación.**

---

## 4. Sistema de APP MÓVIL (`apps/mobile`)

### 4.1 Decisión: una sola app con perfiles

Una única app publicada en Google Play y App Store (**CONDOMINIO 360**) que adapta su navegación al rol
del usuario en el condominio activo:

- **Perfil Residente (app de usuario):** copropietarios e inquilinos.
- **Perfil Guardia:** personal de portería, en el mismo binario, sin publicar una segunda app.

Una sola app reduce el costo de publicación y mantenimiento. Si más adelante la portería usa tabletas
dedicadas, el perfil Guardia puede compilarse como variante (`APP_VARIANT=guard`) sin reescribir código.

### 4.2 Stack

Expo SDK 54 · React Native 0.81 · TypeScript · Expo Router (navegación por archivos) · TanStack Query ·
`expo-secure-store` (tokens) · `expo-notifications` (push) · `expo-camera` (lectura de QR del guardia) ·
`react-native-qrcode-svg` (QR de visitas) · `socket.io-client` (estado en vivo) · EAS Build/Submit para
compilar y publicar.

### 4.3 Navegación

```
app/
  (auth)/login.tsx                 Inicio de sesión
  (resident)/                      Pestañas del perfil Residente
    index.tsx                      Inicio: carrusel de publicaciones, saldo, accesos rápidos
    payments.tsx                   Estado de cuenta y pago (QR / comprobante)
    charge.tsx                     ⚡ SMART CHARGE (sólo si el módulo está activo)
    reservations.tsx               Áreas comunes y mis reservas
    more.tsx                       Visitas QR, paquetes, mantenimiento, notificaciones, perfil
  (guard)/                         Pestañas del perfil Guardia
    scan.tsx                       Escanear y validar pase QR
    visits.tsx                     Bitácora del día
    parcels.tsx                    Registrar paquete recibido
```

### 4.4 SMART CHARGE en la app

- Lista de cargadores con estado en vivo (libre, ocupado, reservado, fuera de servicio).
- **Cargar ahora** o **reservar** (día y hora), objetivo 80 % o 100 %, estimación de energía, tiempo y
  costo antes de confirmar.
- Método de pago: bolsa prepagada de kWh, cargo a expensas o QR al terminar.
- Compra de packs (Moto, Auto, Mediodía Solar, Familia) — precios configurables por el condominio.
- Sesión en curso con kWh, potencia y costo actualizados; avisos al 80 % y al concluir.

### 4.5 Conexión con el sistema web

- **Mismo backend y mismo contrato** que el panel web (`packages/shared`).
- URL de la API configurada en `app.config.ts` → `extra.apiUrl` (variable `EXPO_PUBLIC_API_URL`).
- Tokens en el llavero seguro del teléfono; renovación transparente con el refresh token.
- Registro del token push en `POST /notifications/devices` después del inicio de sesión.
- Tiempo real por Socket.IO cuando la app está en primer plano; push cuando está en segundo plano.

### 4.6 Recursos necesarios para publicar

| Recurso | Uso |
|---|---|
| Cuenta Apple Developer (USD 99/año) | Publicar en App Store, certificados push APNs |
| Cuenta Google Play Console (USD 25 pago único) | Publicar en Play Store |
| Proyecto Firebase (FCM) | Notificaciones push en Android |
| Cuenta Expo/EAS | Compilación en la nube, OTA updates, push |
| Íconos, splash, capturas | Identidad visual SMART CHARGE / CONDOMINIO 360 |
| Política de privacidad publicada | Requisito de ambas tiendas (cámaras, ubicación, datos de menores) |

---

## 5. Infraestructura y despliegue

| Entorno | Composición |
|---|---|
| **Desarrollo** | `infra/docker-compose.yml`: PostgreSQL 16 + MinIO + API + gateway + web; app móvil con Expo Go |
| **Producción mínima** | 1 VPS (4 vCPU, 8 GB) con Docker Compose + Caddy (HTTPS automático) **o** contenedores gestionados (Railway, Render, Fly.io, AWS ECS) + PostgreSQL gestionado |
| **Dominios** | `app.<dominio>` (panel web), `api.<dominio>` (API), `ocpp.<dominio>` (gateway WSS) |

**CI/CD (GitHub Actions):** en cada push/PR → instalación, lint de tipos, compilación de los cinco
paquetes, migraciones contra un PostgreSQL de servicio, pruebas de la API. Las imágenes Docker de `api`,
`ocpp-gateway` y `web-admin` se construyen en `main`.

**Observabilidad:** logs JSON estructurados; endpoint `/api/v1/health`; se recomienda Sentry (web, móvil,
API) y Uptime Kuma para el gateway.

---

## 6. Estructura del repositorio

```
condominio360/
├── apps/
│   ├── api/               API NestJS + Prisma (sistema web – backend)
│   │   ├── prisma/        schema.prisma, migraciones, seed de demostración
│   │   └── src/modules/   un directorio por dominio
│   ├── ocpp-gateway/      Servidor central OCPP 1.6J + simulador de cargador
│   ├── web-admin/         Panel web React (sistema web – frontend)
│   └── mobile/            App Expo (Residente + Guardia + SMART CHARGE)
├── packages/
│   └── shared/            Enums, tipos, validaciones y cliente HTTP
├── infra/                 docker-compose, Caddyfile, scripts de respaldo
├── docs/                  Arquitectura, API, despliegue, ADR, manuales
└── .github/workflows/     Integración continua
```

---

## 7. Plan de implementación por fases

| Fase | Alcance | Estado en este repositorio |
|---|---|---|
| **F0 – Base** | Monorepo, BD, autenticación, multi-tenencia, CI | Implementado |
| **F1 – Núcleo condominio** | Unidades, finanzas, reservas, accesos, paquetería, mantenimiento, publicaciones, notificaciones | Implementado (API + web + móvil) |
| **F2 – SMART CHARGE** | Gateway OCPP, sesiones, tarifas, packs, billetera, reservas de carga | Implementado; validar con cargador real |
| **F3 – Pagos en línea** | Pasarela QR interoperable con un banco boliviano | Interfaz y webhook listos; falta contrato y credenciales del banco |
| **F4 – SMART ENERGY** | Integración con inversores/BESS (Modbus TCP / API Huawei FusionSolar) | Previsto: módulo activable reservado |
| **F5 – Cámaras y analítica** | NVR, streaming cifrado, indicadores comparados entre condominios | Previsto |

---

## 8. Riesgos técnicos y supuestos a verificar

| Riesgo / supuesto | Mitigación |
|---|---|
| Compatibilidad OCPP de los cargadores (modelo/firmware) | Prueba de conexión con el simulador incluido y luego con el equipo real antes de la obra |
| Pagos QR dependen de convenio bancario | Mientras tanto: pago con comprobante y confirmación del contador |
| Tarifas, packs y recargos por mora son **valores de ejemplo** | Configurables por condominio; aprobar según reglamento interno y tarifa de la distribuidora |
| Datos personales y de menores | Política de privacidad, consentimiento, cifrado en tránsito, mínimo de datos |
| Conectividad del cargador | El cargador sigue operando sin red; las transacciones se concilian al reconectar |
| Escala del WebSocket | Gateway separado; con más de ~2.000 cargadores, varias instancias con balanceo por `chargePointId` |
