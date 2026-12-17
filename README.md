# CONDOMINIO 360 + SMART CHARGE

**La nueva generación de comunidades inteligentes.** Plataforma SaaS multi-condominio de ARQPLAN para
administrar condominios, edificios y urbanizaciones, con el módulo extra **SMART CHARGE** para la carga de
vehículos eléctricos (OCPP 1.6J).

| Componente | Carpeta | Tecnología | Usuarios |
|---|---|---|---|
| API central (sistema web – backend) | [`apps/api`](apps/api) | NestJS 11 · Prisma 6 · PostgreSQL 16 · Socket.IO | Todas las apps |
| Gateway OCPP (SMART CHARGE) | [`apps/ocpp-gateway`](apps/ocpp-gateway) | Node.js · `ocpp-rpc` · OCPP 1.6J | Cargadores EV |
| Panel web de administración | [`apps/web-admin`](apps/web-admin) | React 19 · Vite · TanStack Query | Administración, contador, técnico |
| App móvil (residente + guardia) | [`apps/mobile`](apps/mobile) | Expo SDK 54 · React Native · Expo Router | Copropietarios, inquilinos, portería |
| Contrato compartido | [`packages/shared`](packages/shared) | TypeScript · Zod | Web, móvil, API |

📐 **Arquitectura:** [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md) · 🚀 **Despliegue:** [docs/DESPLIEGUE.md](docs/DESPLIEGUE.md) ·
🔌 **API:** [docs/API.md](docs/API.md) (OpenAPI en vivo en `/docs`) · 🧭 **Decisiones:** [docs/adr](docs/adr)

| Panel web – Tablero | Panel web – SMART CHARGE | App – Inicio | App – Cargar |
|---|---|---|---|
| ![](docs/img/web-tablero.png) | ![](docs/img/web-smartcharge.png) | ![](docs/img/app-inicio.png) | ![](docs/img/app-cargar.png) |

---

## Funcionalidades

**Núcleo condominio (CORE)**
- Multi-organización y multi-condominio, roles por condominio (administración, contador, guardia, técnico, residente).
- Unidades, coeficientes, copropietarios/inquilinos, tarjetas RFID.
- Finanzas: emisión mensual de expensas por coeficiente, cargos, pagos con comprobante, confirmación,
  imputación automática a la deuda más antigua, saldo a favor, recargo por mora configurable, webhook de pasarela QR firmado (HMAC).
- Reservas de áreas comunes con control de horario y superposición, aprobación y cobro.
- Accesos: pases QR de visita, validación por el guardia, bitácora de portería.
- Paquetería, mantenimiento (tickets/OT e inventario de activos), publicaciones del carrusel de la app, notificaciones in-app + push, auditoría.
- Pago en línea desde la app (QR, tarjeta, transferencia, billetera) con proveedor **simulado** detrás de `PaymentProvider`.
- Comunidad: agenda con «voy», servicios a domicilio con calificación, preferencias de aviso, cámaras (**simulado**) y reportes de seguridad atendidos por portería.
- Indicadores del condominio y comparación entre condominios; Plataforma corporativa con módulos por condominio.

**SMART ENERGY**
- Balance FV, BESS, red, consumo y carga EV cada 5 min (FV/BESS/red con proveedor **simulado**), reglas de despacho, simulación de corte y reparto de potencia a los cargadores con `SetChargingProfile`.

**Verde Toborochi y Rincón de los velatacuses**
- Captura de carbono **estimada** por especie (no es un crédito de carbono verificado), adopción y cuidado de árboles, bitácora y crecimiento.
- Rincón de los velatacuses con consentimiento del adulto responsable: videos, quiz validado en el servidor, juegos, puntos e insignias.

**SMART CHARGE (módulo activable por condominio)**
- Servidor central OCPP 1.6J: Boot, Heartbeat, Status, Authorize, Start/Stop Transaction, MeterValues;
  RemoteStart/Stop, ReserveNow, CancelReservation, Reset, ChangeAvailability.
- Cargar ahora o reservar, objetivo 80 % / 100 % con detención automática, estimación de energía, tiempo y costo.
- Cobro con bolsa prepagada de kWh (packs con ventana horaria, consumo FIFO), con expensas o QR al terminar.
- Tarifa general y tarifa de horario solar; inicio local con tarjeta RFID; falla de cargador → OT automática.
- Estado en vivo por WebSocket en el panel y en la app.

---

## Inicio rápido (desarrollo)

Requisitos: Node.js 22, PostgreSQL 16 (o Docker), y para la app la aplicación **Expo Go** en el teléfono.

```bash
npm install                                   # instala todos los workspaces
cp apps/api/.env.example apps/api/.env        # ajustá DATABASE_URL y secretos
npm run build:shared
npm run db:migrate                            # crea las tablas
npm run db:seed                               # datos de demostración

npm run dev:api        # API en http://localhost:3000/api/v1  (Swagger: http://localhost:3000/docs)
npm run dev:ocpp       # Gateway OCPP en ws://localhost:9000/ocpp/<chargePointId>
npm run dev:web        # Panel web en http://localhost:5173
npm run dev:mobile     # App: escaneá el QR con Expo Go (EXPO_PUBLIC_API_URL con la IP de tu PC)

npm run simulate:charger -- --id TOBOROCHI-CP01   # cargador simulado
node scripts/smoke-test.mjs                        # prueba de extremo a extremo (358 verificaciones, todas las fases)
node scripts/compare-screens.mjs                   # prototipo vs implementación, claro y oscuro (35 pantallas → docs/capturas)
```

Con Docker: `docker compose -f infra/docker-compose.yml --env-file infra/.env up -d --build`. En Railway (entornos `demo` y `produccion`): ver [DESPLIEGUE §2](docs/DESPLIEGUE.md).

### Usuarios de demostración (contraseña `Demo2026!`)

| Usuario | Rol | Dónde |
|---|---|---|
| `admin@toborochi.bo` | Administración (2 condominios) | Panel web |
| `contador@toborochi.bo` | Contador | Panel web |
| `tecnico@toborochi.bo` | Técnico | Panel web |
| `residente@toborochi.bo` | Copropietaria Casa C-07 (RFID `RFID-C07-0001`) | App móvil |
| `guardia@toborochi.bo` | Guardia de portería | App móvil |
| `superadmin@condominio360.bo` | Superadministrador | Panel web |

---

## Estructura

```
condominio360/
├── apps/
│   ├── api/            prisma/ (schema, migraciones, seed) · src/modules/<dominio>
│   ├── ocpp-gateway/   src/index.ts (servidor OCPP) · src/simulator.ts (cargador simulado)
│   ├── web-admin/      src/pages/* · Dockerfile + plantilla nginx
│   └── mobile/         app/(auth) · app/(resident) · app/(guard) · src/
├── packages/shared/    enums, tipos, validaciones, cliente HTTP, cálculo de carga
├── infra/              docker-compose, Caddyfile (HTTPS), respaldo, railway/ (Config as Code)
├── scripts/            smoke-test.mjs · compare-screens.mjs
├── docs/               arquitectura, API, despliegue, ADR, PLAN-PARIDAD, prototipos y capturas
└── .github/workflows/  CI: compilación, migraciones, pruebas y E2E con cargador simulado
```

## Verificación antes de cada commit

```bash
npm run build:shared
npm run build -w @condominio360/api && npm test -w @condominio360/api
npm run build -w @condominio360/web-admin
npm run typecheck -w @condominio360/mobile
node scripts/smoke-test.mjs            # con API + gateway + simulador levantados, sobre una base recién sembrada
node scripts/compare-screens.mjs       # con el panel web (5173) levantado
```

## Valores que se deben validar antes del uso real

Las tarifas (Bs 1,80/kWh; solar Bs 1,50/kWh), los precios de los packs, el presupuesto mensual y el recargo
por mora del seed son **valores de ejemplo**: se configuran por condominio y deben aprobarse según el
reglamento interno y la tarifa vigente de la distribuidora. La compatibilidad OCPP de cada cargador
(modelo, firmware, perfil de seguridad) debe probarse antes de la obra. Los pagos QR automáticos requieren
convenio con un banco; mientras tanto se usa pago con comprobante y confirmación del contador. El factor de
emisión (0,45 kg CO₂/kWh) y los factores de captura por especie son de ejemplo y configurables.

© ARQPLAN Internacional — uso privado.
