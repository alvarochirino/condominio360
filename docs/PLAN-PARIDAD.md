# Plan de paridad con los prototipos

Objetivo: que el panel web y la app móvil queden **idénticos** a `docs/prototipos/admin-v0.1.html` y
`docs/prototipos/app-residente-v0.3.html`, con toda la lógica real (API + base de datos).
Estado: ✅ hecho · 🟡 parcial (lógica existe, interfaz distinta o incompleta) · ❌ falta.

## A. Panel web (prototipo admin v0.1)

| # | Vista del prototipo (`NAV`) | Secciones del prototipo | Estado actual | Qué falta |
|---|---|---|---|---|
| W0 | Marco general | Barra lateral con íconos `IC`, barra superior con selector de condominio, perfil corporativo/local, reloj y velocidad de simulación, toasts, modales | ✅ (fase 1) | Rehacer `Layout` con el HTML/CSS exacto; selector corporativo↔local según rol; toasts; modal genérico igual |
| W1 | Control Room | Flujo de potencia en tiempo real (`flowBuild/flowUpdate`), Novedades del día, Curva de potencia (`drawChart`), KPIs (`kpi`) | ✅ (fase 1; FV/BESS/red simulados) | Vista nueva; flujo de potencia y curva salen del módulo Energía (W7) y de sesiones EV; novedades desde auditoría + notificaciones |
| W2 | Copropietarios | Copropietarios y unidades, Estado de cuenta (`openStatement`) | ✅ (fase 2) | Tabla y modal idénticos; alta/edición de copropietarios como en el prototipo |
| W3 | Expensas y pagos | Selector de período, Emitir expensas, **Cuota extraordinaria**, Cargos por concepto, Últimos movimientos, cobranza (`cobranza`, `inMora`) | ✅ (fase 2; conciliación sin extracto real) | API: `POST /finance/charges/extraordinary` prorrateada por coeficiente; agregados por concepto y período; mora por unidad; interfaz idéntica |
| W4 | Áreas comunes | Nueva reserva (desde administración), **Reglamento por área**, Próximas reservas | ✅ (fase 2) | Campo `rules` (texto) y fotos en `CommonArea`; reserva a nombre de una unidad; interfaz idéntica |
| W5 | Accesos y paquetería | Autorizar ingreso con QR temporal (`qrSvg`), Recepción de paquetes, Registro de visitas | ✅ (fase 2; QR simulado como en el prototipo) | Unificar en una vista idéntica; QR generado por administración |
| W6 | Movilidad eléctrica | Cargadores (iniciar carga desde administración, `startSession`), **Tarifas y políticas de uso**, Sesiones recientes, falla → OT (`fault`, `repair`) | ✅ | Modelo `ChargingPolicy` (duración máxima, tolerancia, tarifa por ocupación, cupo por unidad); inicio asistido por administración; interfaz idéntica |
| W7 | Energía · EMS | Curva de potencia del día, Balance instantáneo, Acumulado del día, **Reglas de prioridad y despacho**, Integración de equipos, modos y corte de red | ✅ (fase 4; proveedor simulado) | Módulo `SMART_ENERGY` completo (ver C.1) con proveedor simulado y adaptador Huawei pendiente |
| W8 | Mantenimiento | Órdenes de trabajo, **Inventario de activos** | ✅ | Modelo `Asset` (equipo, ubicación, estado, próxima mantención); OT ligada a activo |
| W9 | Indicadores | Indicadores del condominio, **Comparación entre condominios** (vista corporativa) | ✅ (fase 4) | `GET /analytics/condominium` y `GET /analytics/organization` (cobranza, mora, reservas, energía, EV, tickets) |
| W10 | Plataforma | Organizaciones y módulos contratados (`mkTenant`), Hoja de ruta, Auditoría (`audit`) | ✅ (fase 4; sin alta de condominio ni filtros de auditoría) | Vista corporativa de organizaciones/condominios/módulos; alta de condominio; auditoría con filtros |

## B. App móvil (prototipo app v0.3)

| # | Pantalla del prototipo | Elementos | Estado | Qué falta |
|---|---|---|---|---|
| M0 | Marco | `TABS` Inicio/Pagos/**Cargar (fab)**/Reservar/Más con insignia de no leídos, pila de pantallas (`push/back`), hojas (`sheet`), toasts (`toast`/`note`), modo oscuro | ✅ (fase 5) | Barra, fab y hojas idénticas; fuentes Plus Jakarta Sans + Inter (`@expo-google-fonts`) |
| M1 | Inicio | Saludo, carrusel administrado (`carHtml/carInit/carGo`, `slideArt/slidePic`), “Lo que viene”, sesión en curso mini (`evMini`), accesos | ✅ (fase 5; sin clima ni accesos de fases 6–7) | Ilustraciones y estilo exactos del carrusel; tarjeta “Cargá al mediodía con el sol del techo” |
| M2 | Pagos | Estado de cuenta, desglose pendiente (`pendBreak`), **hoja de pago** (`paySheet`: QR interoperable, tarjeta, transferencia, billetera), “¡Listo, pagado!” | ✅ (fase 5; pasarela simulada) | Hoja de métodos idéntica; QR interoperable vía proveedor de pagos (interfaz + webhook ya existen) |
| M3 | Cargar | “Cargá tu vehículo”, auto/moto, ¿Cuándo?, ¿Hasta cuánto?, ¿Cómo pagás?, estimación (`est`), sesión grande con anillo (`sesBig`, `ringSvg`), aviso “¡Ya está al 80 %!”, reservas de carga, Packs (`PACKS` con colores) | ✅ (fase 5) | Interfaz idéntica (anillo, chips, hojas); lógica ya implementada |
| M4 | Reservar | Áreas con galería de fotos (`spacePic/spaceSvg`), días (`dayName`), franjas, pago de reserva, pase para invitados (`respass`), Mis reservas | ✅ | Galería y estilo; pase QR de la reserva |
| M5 | Más → Agenda | “Lo que viene” (expensas, reservas, eventos, obras) | ✅ | `GET /agenda` que combina fuentes |
| M6 | Más → Avisos | “Avisos que querés recibir” (`pref`) | ✅ | Modelo `NotificationPreference`; filtrar envíos por categoría |
| M7 | Más → Visitas y portería | Autorizar visita, **Autorizar delivery**, Retirar paquete, **Llamando a portería**, **Reportar a seguridad** | ✅ | Tipo de pase `DELIVERY`; modelo `SecurityIncident`; llamada (enlace `tel:` a portería configurada) |
| M8 | Más → Servicios y pedidos | Mis pedidos, solicitud de servicio (`svc/svcreq`), “¿Qué tal el servicio?” (calificación) | ✅ | Modelos `ServiceCatalog`, `ServiceRequest` con calificación |
| M9 | Más → Cámaras | Escena de cámaras (`camScene`) | ✅ | Interfaz idéntica con proveedor simulado; integración NVR/streaming cifrado en fase posterior |
| M10 | Verde Toborochi | Adoptá un árbol con tus changos, Cuidados de hoy, Cómo va creciendo (`treeArt`), Bitácora, Mes a mes (`treeTotal`), carnet | ✅ | Modelos `Tree`, `TreeAdoption`, `TreeCareLog`, `CarbonFactor`; texto: estimación, no crédito verificado |
| M11 | Rincón de los changos | Videos (`vidScene`), Juegos (quiz, memoria, separación de residuos), Normas, Mis insignias, puntos (`addPts`) | ✅ | Modelos `KidsContent`, `KidsProgress`, `Badge`; consentimiento del adulto |
| M12 | Portada (administración) | Editor de publicaciones (`adm`, `admed`, `admreset`) | ✅ en web | En la app sólo para rol administración, si se desea |

## C. Modelos y endpoints nuevos (resumen)

1. **SMART ENERGY**: `EnergySite`, `EnergyAsset` (FV, BESS, medidor, red, cargadores), `EnergyReading`
   (potencias W y energía Wh por intervalo), `DispatchRule` (prioridad, modo, umbrales), `GridEvent` (corte).
   Proveedor `EnergyProvider` con `SimulatedProvider` (curva solar, consumo, BESS, EV) y `HuaweiFusionSolarProvider`
   (pendiente: API Northbound / Modbus TCP). Endpoints: `/energy/live`, `/energy/curve?date`, `/energy/totals`,
   `/energy/rules`, `/energy/assets`, `/energy/mode`.
   **Fase 4 ✅** con dos ajustes: `DispatchRule` quedó como columnas de `EnergySite` (una sola regla por sitio, como el
   formulario `fEms`) y el modo se cambia con `PUT /energy/rules` (no hay `/energy/mode`). Se agregó `POST /energy/outage`.
2. **Finanzas**: cuota extraordinaria prorrateada; agregados por concepto/período; métodos de pago en la hoja.
   **Fase 5**: `PaymentProvider` con `SimulatedPaymentProvider`; `POST /finance/payments/checkout` y
   `POST /finance/payments/:id/check`; el webhook existente confirma pagos de cualquier proveedor.
3. **Áreas**: `rules`, fotos; reserva con pase QR para invitados.
4. **EV**: `ChargingPolicy`; inicio asistido.
5. **Mantenimiento**: `Asset`.
6. **Analítica**: condominio y organización.
7. **Comunidad**: `NotificationPreference`, `SecurityIncident`, pase `DELIVERY`, `ServiceRequest`, agenda.
8. **Verde Toborochi** y **Rincón de los changos**.

## D. Fases (una rama y un PR por fase)

| Fase | Alcance | Criterio de aceptación |
|---|---|---|
| 0 ✅ | Tokens, fuentes, componentes base web y móvil, script `scripts/compare-screens.mjs` | Capturas del marco iguales en claro/oscuro |
| 1 ✅ | W0 + W1 (Control Room con datos EV; energía simulada) | Captura igual; datos reales |
| 2 ✅ | W2 + W3 + W4 + W5 | Flujos de cobro, reservas y accesos completos contra la API |
| 3 ✅ | W6 + W8 | Políticas EV y activos funcionando; OT por falla ligada a activo |
| 4 ✅ | W7 (SMART ENERGY simulado) + W9 + W10 | EMS con curva, balance y reglas; comparación corporativa |
| 5 ✅ | M0 + M1 + M2 + M3 | App: inicio, pagos y carga idénticos |
| 6 ✅ | M4 + M5 + M6 + M7 + M8 + M9 | Reservas, agenda, avisos, portería, servicios, cámaras |
| 7 ✅ | M10 + M11 | Verde Toborochi y Rincón de los changos con consentimiento |
| 8 ✅ | Prueba E2E ampliada + revisión visual final | `smoke-test.mjs` cubre todo; 0 diferencias visibles |

## E. Registro de fases

### Fase 0 ✅ — Base visual (rama `feat/fase-0-base-visual`)
- Web: `src/styles.css` es copia literal del CSS del prototipo; las variables de color se generan desde
  `ADMIN_TOKENS` (`src/theme.ts`). Fuentes Plus Jakarta Sans + Inter. Íconos `IC` en `<Icon />`
  (generados con `npm run gen:icons`); se quitó lucide-react. Componentes `Kpi`, `Chip`, `Modal`, toasts.
  Marco (aside + barra superior) con el HTML y las clases del prototipo.
- Móvil: fuentes con `@expo-google-fonts`, `src/theme.ts` desde `APP_TOKENS` (claro/oscuro), íconos `svgI`
  con react-native-svg, `src/ui.tsx` (Card, Button, Chip, Badge, Sheet, Toast) con medidas del prototipo,
  barra de pestañas y botón central iguales. Se quitó @expo/vector-icons.
- `scripts/compare-screens.mjs` → `docs/capturas/marco-web.png` y `marco-app.png`.
- Diferencias de marco que quedan a propósito (datos reales, no simulación): sin selector de velocidad
  ni etiqueta «Datos simulados»; el reloj muestra la hora real de La Paz; el perfil corporativo/local
  se deriva del rol (selector deshabilitado); el pie de la barra lateral muestra usuario y «Salir».
- Pendiente para W0/fase 1+: vistas Energía · EMS e Indicadores; Publicaciones y Configuración siguen en
  el menú hasta reubicarse; Paquetería se muestra dentro de «Accesos y paquetería» (unificación W5 en fase 2).
  `src/compat.css` y los alias del tema móvil son de transición: cada fase borra lo que deje de usar.

### Fase 1 ✅ — Marco del panel y Control Room (rama `feat/fase-1-control-room`)
- Control Room (`apps/web-admin/src/pages/ControlRoom.tsx`) con `kpi`, `flowBuild/flowUpdate` (`PowerFlow`),
  `drawChart` + leyenda (`PowerChart`) y «Novedades del día», mismos textos y orden que `V.control`.
- API: `GET /energy/live` con interfaz `EnergyProvider` y `SimulatedEnergyProvider` (port de `step()`,
  determinístico por condominio y día). **Simulado:** FV, BESS, red y consumo, con los parámetros de ejemplo de
  Toborochi (60 kWp, BESS 100 kWh/50 kW, red 80 kW) en `DEFAULT_SITE`. **Real:** potencia y curva EV desde
  sesiones y MeterValues. La fase 4 agrega EnergySite, reglas, modos y el proveedor Huawei.
- API: `GET /dashboard/feed` (auditoría redactada + avisos al personal agrupados + inicio/fin de cargas) y
  `chargersFaulted` en `/dashboard/summary`.
- Perfil corporativo: el selector «Perfil» aparece sólo para ORG_ADMIN/SUPER_ADMIN; en vista local se bloquea el
  selector de condominio. `/auth/me` devuelve todos los condominios al superadministrador y los de su
  organización al ORG_ADMIN, y `AccessGuard` reconoce al ORG_ADMIN en toda su organización.
- Paquete del subtítulo (`packageLabel`): se deriva de los módulos hasta que exista el plan contratado (W10).
- Seed: Toborochi con SMART ENERGY activo (en el prototipo es «SMART COMPLETE»).
- Sin cambios respecto de la fase 0: no hay selector de velocidad ni etiqueta «Datos simulados»; el reloj es real.

### Fase 2 ✅ — Comunidad: copropietarios, expensas, áreas comunes y accesos (rama `feat/fase-2-comunidad`)
- **W2 Copropietarios** (`pages/Units.tsx`, `components/Statement.tsx`): tabla `V.comunidad` con búsqueda y filtro
  (Todas / En mora / Con inquilino) y estado Al día / Mes pendiente / En mora. Al hacer clic en una fila se abre
  `openStatement`, con el libro y su saldo corrido, y `fPay` registra el pago con los medios de `METH`.
  Se agregó `EWALLET`, «Billetera electrónica». `GET /units` devuelve `inMora`.
- **W3 Expensas y pagos** (`pages/Finance.tsx`): KPI, «Emitir expensas de <período siguiente>» con presupuesto,
  cuota extraordinaria, cargos por concepto, «Conciliar N pagos» y últimos 14 movimientos.
  - Las reglas puras están en `modules/finance/ledger.ts`, con prueba en `ledger.spec.ts`:
    - `prorate`: mayor resto, la suma es exactamente el total. Lo usan la cuota extraordinaria, la emisión mensual y el seed.
    - Período activo: el último período de expensas emitido.
    - Conceptos del período: expensas y cuotas por código de período; EV, packs y reservas por fecha del mes en La Paz.
    - Mora: el saldo supera lo cargado en el período activo.
  - Endpoints nuevos: `POST /finance/charges/extraordinary`, `GET /finance/summary`, `POST /finance/payments/reconcile`.
  - «Cobrado» cuenta lo imputado a expensas y cuotas del período. Un pago informado pero todavía no conciliado
    no cuenta como cobrado; en el prototipo sí cuenta.
  - La conciliación confirma los pagos pendientes. Todavía no se empareja contra un extracto bancario real.
- **W4 Áreas comunes** (`pages/Reservations.tsx`):
  - Migración `20261214120000_fase2_comunidad`: `CommonArea.rules`, `depositCents`, `slots` y `maxPerSlot`.
    `photos` ya existía desde la migración inicial.
  - Reservas por turno y con cupo por turno.
  - La administración reserva a nombre de una unidad y la reserva queda aprobada; la tarifa se carga a la cuenta.
  - Al cancelar se anula el cargo y el pago vuelve como saldo a favor. Con menos de 24 h se aplica una
    penalización del 50 %.
- **W5 Accesos y paquetería** (`pages/Access.tsx`, vista unificada; se borró `Parcels.tsx`):
  - Migración: `AccessPass.kind` (Visita, Delivery, Proveedor, Mudanza).
  - `GET /access/visits` devuelve el estado según la bitácora.
  - «Registrar ingreso» y «Registrar salida» usan `POST /access/validate`. La salida se admite aunque el pase
    haya vencido o se haya usado.
  - `QrSvg` porta `qrSvg` del prototipo: es un QR simulado y el código real se valida en portería.
  - Al entregar un paquete ya no se exige el nombre de quien lo recibe.
- **Seed** (con los datos de `mkTenant`):
  - 36 casas C-01…C-36 con superficie, coeficiente y dueño de las listas FIRST/LAST. El generador es determinístico.
  - Inquilinos y libro de oct./nov. Presupuesto de Bs 54.000.
  - Las 5 áreas con turnos, tarifas, garantías y reglamento, más 4 reservas próximas.
  - 4 visitas, 2 de ellas dentro, y 3 paquetes.
- Quitado a propósito porque no está en el prototipo:
  - Alta de unidades y residentes, aprobación de reservas pendientes y rechazo individual de pagos.
  - Los endpoints siguen disponibles.
- Capturas: `docs/capturas/copropietarios.png`, `finanzas.png`, `reservas.png`, `accesos.png`, `estado-cuenta.png`.

### Fase 3 ✅ — Movilidad eléctrica e infraestructura (rama `feat/fase-3-ev-mantenimiento`)
- **Migración `20261215000000_fase3_ev_mantenimiento`**:
  - `ChargingPolicy` (una por condominio): límite EV, asignación de potencia, duración máxima, tolerancia de
    reserva, tarifa por ocupación y su gracia, sesiones simultáneas por unidad.
  - `Asset`: código, sistema, ubicación, estado, frecuencia, último mantenimiento, garantía y cargador asociado.
  - Órdenes de trabajo: `number` (OT-1001…), `kind` (preventivo/correctivo), `provider`, `assetId`, `closedAt`.
    Las órdenes existentes se numeran en la migración.
  - Cargadores privados (`Charger.ownerUnitId`). Sesiones con vehículo, batería, prioridad y ocupación.
- **Políticas** (`modules/smartcharge/charging-policy.ts`, con prueba en `charging-policy.spec.ts`), aplicadas en
  `SmartChargeService`:
  - Al iniciar: cupo de sesiones por unidad (409), cargador privado → la unidad propietaria paga, objetivo mayor
    que la batería inicial.
  - En el mantenimiento periódico: se detienen las cargas que superan la duración máxima. Las reservas vencen
    pasada la tolerancia.
  - Al liberarse el conector: la ocupación que pasa la gracia se cobra a la unidad (cargo EV `IDLE-<sesión>`).
  - `allocatePower` (prioridad / equitativo, pausa por debajo de 1,4 kW) está probado pero **todavía no se envía a
    los cargadores**: el gateway no implementa `SetChargingProfile`. Queda para la fase 4 junto con el EMS. Hasta
    entonces «Disponible para EV ahora» muestra el límite configurado.
- **Falla → OT**:
  - Un `StatusNotification` Faulted o «Reportar falla» detiene las sesiones y deja el cargador fuera de servicio.
  - Se abre una OT correctiva (marcada `auto`) sobre el activo del cargador y el activo pasa a «en mantenimiento».
  - «Marcar reparado», o cerrar la OT en Mantenimiento, cierra las órdenes, deja el equipo disponible y envía
    `ChangeAvailability` Operative.
  - Cerrar una OT preventiva actualiza el último mantenimiento del activo.
- **W6 Movilidad eléctrica** (`pages/SmartCharge.tsx`): port de `V.ev`.
  - Una tarjeta por cargador. Inicio asistido con el modal `evStart`, con `VEH`, batería, objetivo y prioridad;
    envía RemoteStartTransaction.
  - «Tarifas y políticas de uso» (tarifa, límite, asignación) y «Sesiones recientes» del día.
  - Los campos de política que el prototipo no muestra están en **Configuración → Políticas de carga EV**.
- **W8 Infraestructura y mantenimiento** (`pages/Maintenance.tsx`): port de `V.facility`.
  - Órdenes con Iniciar / Cerrar, inventario con Próximo vencido / próximo / al día y Garantía, y «Programar».
  - También se listan los tickets que los residentes reportan desde la app; en Activo muestran su unidad.
- **Endpoints**: `GET`/`PUT /smartcharge/policy`, `POST /smartcharge/chargers/:id/fault` y `/repair`,
  `GET /maintenance/assets`. `POST /maintenance/tickets` acepta `assetId` y `kind`; `PATCH` acepta `provider`.
- **Seed**:
  - Los 6 cargadores del prototipo: EV-01 (`TOBOROCHI-CP01`, el del simulador), EV-02…EV-06, EV-04 de 22 kW,
    EV-05 privado de C-07 y EV-06 privado de C-21.
  - 19 activos y las 3 órdenes del prototipo (OT-1001…1003), más la política de ejemplo.
- **Diferencias con el prototipo**:
  - Las OT automáticas quedan con proveedor «Por asignar». El prototipo asigna «ARQPLAN SOLAR O&M».
  - El texto del modelo en la tarjeta se arma con el tipo y la potencia de los conectores.
- Capturas: `docs/capturas/movilidad-electrica.png` y `mantenimiento.png`. Para que coincidan con el prototipo
  se tomaron con los 6 simuladores, EV-01 y EV-03 en falla y 3 cargas en curso.

### Fase 4 ✅ — Energía, indicadores y plataforma (rama `feat/fase-4-energia`)
- **Migraciones**:
  - `20261216000000_fase4_energia`: `EnergySite` (equipos, reglas de despacho, tarifa de red, factor de emisión, corte),
    `EnergyAsset`, `EnergyReading` (una cada 5 min, única por condominio e instante), `GridEvent` y
    `ChargeSession.powerLimitW`. `ModuleKey` suma COMMUNITY, PAY, ACCESS, FACILITY y ANALYTICS.
  - `20261216000100_fase4_modulos_y_sitio`: activa los 5 módulos nuevos en los condominios existentes (nada deja de
    funcionar) y crea el sitio de ejemplo donde SMART_ENERGY ya estaba activo.
- **EMS (W7)**:
  - `energy/ems-engine.ts`: port puro de `step()` del prototipo (curva solar con nubosidad, perfil de consumo,
    BESS con reserva y rendimiento, red con límite, excedente inyectado o recortado, modos solar / tarifa 18–23 h /
    respaldo, corte con 26 % de carga crítica). Probado en `energy.spec.ts`.
  - `EnergyProvider` → `SimulatedEnergyProvider` (semilla por condominio e instante: determinístico).
    `HuaweiFusionSolarProvider` es sólo la interfaz con el TODO documentado; no se inventaron endpoints.
  - `EnergyService`: un cron cada 5 min completa las lecturas desde la última (o desde las 00:00) con la potencia EV
    real de los MeterValues, y guarda `EnergyReading`. `/energy/live` suma la muestra del intervalo en curso.
  - **Gestión de potencia EV real**: el margen `evAvailable` se reparte con `allocatePower` y se envía a cada
    cargador con `SetChargingProfile` (nuevo comando del gateway y del simulador). En un corte el límite es 0 y la
    carga se suspende; al restablecer vuelve. Se reaplica cada 5 min y al cambiar reglas o el estado de red.
  - Vista `pages/Energy.tsx` (port de `V.energia`): KPIs, curva, balance, acumulado, reglas (`fEms`), integración
    de equipos (los 5 del prototipo, estado «Simulador») y «Simular corte de red» / «Restablecer red».
  - Movilidad eléctrica: «Disponible para EV ahora» sale del EMS, o «Corte de red: cargas suspendidas».
  - Novedades del Control Room: corte y restablecimiento de red (textos del prototipo).
- **Indicadores (W9)**: `pages/Analytics.tsx` (port de `V.analytics`). `GET /analytics/condominium` (libro contable,
  EMS y registros operativos) y, en el perfil corporativo, la comparación con `GET /analytics/organization`.
- **Plataforma (W10)**: `pages/Platform.tsx` (port de `V.plataforma`, sólo perfil corporativo).
  - Los 7 módulos del prototipo por condominio (`PUT /platform/condominiums/:id/modules/:key`; 409 «Sin
    infraestructura instalada» para Energía sin FV o Movilidad EV sin cargadores). El paquete se deriva de los módulos.
  - Los módulos se aplican en la API (`@RequireModule`): Comunidad (reservas), Pagos (finanzas), Accesos (accesos y
    paquetería), Mantenimiento, Indicadores, Energía y Movilidad EV. El menú los filtra igual que `allowed`.
  - Auditoría de la organización con frases en castellano (`platform/audit-text.ts`), últimas 25.
- **Seed**: Torre Cupesí (48 deptos., SMART COMPLETE, 4 cargadores, FV 40 kWp + BESS 60 kWh en ahorro en punta,
  reparto equitativo) y Urbanización Motacú (30 lotes, SMART COMMUNITY), como `DEF` del prototipo. Reemplazan al
  «Edificio Demo Equipetrol» en bases nuevas (en una base existente ese condominio queda, sin uso).
- **Pendiente**:
  - Integración real Huawei (FusionSolar Northbound / Modbus TCP) según la documentación vigente del fabricante.
  - Los cargadores de Cupesí no tienen simulador: figuran fuera de línea.
  - Plataforma: alta de condominios y filtros de auditoría. La Hoja de ruta es el texto fijo del prototipo.
- Capturas: `docs/capturas/energia.png`, `indicadores.png` y `plataforma.png` (más el resto de pantallas web
  regeneradas por el cambio de menú), sobre una base recién sembrada.

### Fase 5 ✅ — App: marco, inicio, pagos y carga (rama `feat/fase-5-app-nucleo`)
- **Migración** `20261217000000_fase5_app_nucleo`: `ChargeBilling.TARJETA_AL_TERMINAR`; `Vehicle` (vehículos de la unidad,
  `S.veh` del prototipo); `ChargerReservation` con forma de cobro, batería inicial y estimación; `ChargeSession.notify80` y
  `notifyEnd`; `Announcement` con `art`, `dates`, `details` y `responsible` (detalle de `DEF_SLIDES`);
  `EnergyPack.color`; `Payment.concept` y `checkoutExpiresAt`.
- **API**:
  - Pagos: `PaymentProvider` → `SimulatedPaymentProvider` (**simulado**). QR con vencimiento de 15 min, tarjeta y
    billetera con referencia del proveedor, transferencia con referencia `<unidad>-<período>` (ej. `C-07-NOV26`).
    «Ya pagué» consulta la pasarela (`/check`); el simulado siempre responde pagado. Un cobro de pasarela en curso
    no cuenta como «pendiente de conciliar» ni se puede conciliar a mano.
  - Carga: `GET /smartcharge/vehicles`, `GET /smartcharge/connectors/:id/booked?date=` (horarios tomados),
    `PATCH /smartcharge/sessions/:id` (meta 80/100 % y avisos; si ya llegó a la nueva meta, se detiene). La
    estimación usa la física del prototipo (`pw`/`est` → `chargePowerKw`/`chargeTime` en shared). El aviso al
    80 % lleva el texto del prototipo y respeta los interruptores de la sesión. Cargas con QR o tarjeta al terminar
    abren la hoja de pago en la app al completarse.
- **App** (`apps/mobile`): piezas del prototipo en `src/kit.tsx`, ilustraciones en `src/art.ts` (`slideArt`,
  `spaceSvg`, `ringSvg`), hoja de pago en `src/pay.tsx`. Pantallas: Inicio (carrusel con autoavance, detalle e
  interés), Pagos, Pagar, Cargar (`sesBig`, reservas, «¿Por qué al 80 %?»), Cargar ahora / Reservar carga y Promos.
  Aviso «¡Ya está al 80 %!» como hoja en cualquier pantalla. La insignia de «Más» suma no leídas y paquetes por retirar.
- **Seed**: las 7 publicaciones de `DEF_SLIDES` (fechas del mes siguiente), packs con descripción y color del
  prototipo, y los dos vehículos de C-07 (BYD Dolphin 3487KTR y moto MOT-218).
- **Decisiones** (regla 3: nada inventado):
  - El clima de la cabecera («31 °C, soleado») no se muestra: no hay fuente real todavía.
  - Accesos de Inicio sólo a pantallas existentes; Cámaras, Agenda, Verde, Changos y Servicios llegan en las fases 6–7.
    «Lo que viene» se arma en la app con reservas y publicaciones hasta que exista `/agenda` (fase 6).
  - Las publicaciones de evento («¡Voy!») abren el detalle; la confirmación de asistencia llega en la fase 6.
  - «Gestionar portada» no está en la app: el editor sigue en el panel web (M12).
  - «Cargar ahora» inicia la carga por OCPP (RemoteStart); el escaneo del QR del cargador queda pendiente, por eso
    no se muestra la nota «Simulación: …» del prototipo.
  - El panel (admin v0.1) no tiene estaciones de moto (M-01/M-02 de la app); se listan los cargadores del
    condominio para auto y moto, y la estimación usa la potencia del vehículo elegido.
  - La residente de demostración es Carla Rivero (seed), no «Mariana».
  - Se quitó «Informar un pago» con comprobante de Pagos: no está en el prototipo (el panel sigue conciliando).
- **Ajustes tras las capturas**:
  - Portada: la API ocultaba eventos y obras futuros porque en ellos `startsAt` es la fecha del evento; ahora se
    anuncian antes (el prototipo sólo filtra por `show`). El carrusel muestra las 7 publicaciones.
  - `Button` no parte el texto (`.btn{white-space:nowrap}`); `Sum` replica el grid de `.sum` (columna de valores
    común y línea 1,45); `Opt` y descripciones de packs con la línea heredada del prototipo; insignia de kWh en dos filas.
  - Reservar carga: «Tu cargador privado · garaje C-07» y ubicaciones del prototipo en el seed («Parqueo común · fila A»,
    «Parqueo común · AC 22 kW»). El cargador preseleccionado es el primero libre, como en el prototipo.
  - `compare-screens` inicia una carga real en EV-01 (simulador OCPP) antes de capturar «Cargar», para comparar `sesBig`.
- **Verificación**: builds, 53 pruebas de la API, typecheck de la app, `smoke-test` 132/132 sobre base recién sembrada y
  capturas `marco-app`, `pagos-app`, `cargar-app`, `packs-app`, `creserve-app` (claro y oscuro).
  Diferencias que quedan, todas de datos o decisiones de arriba: nombre de la residente, montos, mes de la expensa,
  EV-03 (existe en el panel), clima, accesos de fases 6–7 y el enlace de demostración «Gestionar portada».
- **Pendiente** (fuera de la fase): proveedor real de pagos (QR interoperable / tarjeta) cuando se elija la entidad.

### Fase 6 ✅ — App: reservas, agenda, avisos, portería, servicios y cámaras (rama `feat/fase-6-app-comunidad`)
- **Migración** `20261218000000_fase6_app_comunidad`: `Condominium.gateLabel`/`gatePhone` (portería); `Reservation`
  con motivo, invitados, homenajeado y `passCode`; `AccessPass.deliveryMode`; `Parcel.pickupCode`; `ChargeType.SERVICIO`;
  modelos `CommunityEvent` + `EventAttendance`, `NotificationPreference`, `ServiceCatalog`, `ServiceRequest` (con
  calificación) y `SecurityIncident`.
- **API** (módulo `community`):
  - `GET /agenda` («Lo que viene»), `POST /agenda/:id/going` (¡Voy! / Ya no voy; los avisos no llevan asistencia),
    alta/edición/baja para la administración con aviso a residentes.
  - `GET/PUT /notifications/preferences`: `NotificationsService` filtra cada envío por categoría
    (pagos, paquetes, agenda, ev, verde, seguridad). `POST /notifications/read-all`.
  - Reservas: `GET /common-areas/:id/booked?month=`; con invitados se crea un pase de acceso (QR) ligado a la reserva,
    que se activa al aprobarse y se revoca al cancelarse. Invitados por encima del aforo → 400.
  - Portería: pase `DELIVERY` con modo (portería / hasta la puerta); `POST /parcels/:id/pickup` (retiro con código
    `P-####`); teléfono de portería configurable; `POST /security/incidents` avisa a GUARDIA y ADMINISTRADOR.
  - Servicios: catálogo, pedidos (franjas 08–18 h), confirmación de administración y calificación, que genera el
    cargo `SERVICIO` en la cuenta de la unidad.
  - Cámaras: `CameraProvider` → `SimulatedCameraProvider` (**simulado**, 5 escenas `camScene`); cada visualización se
    audita. Integración NVR/streaming cifrado en fase posterior.
- **App**: Reservar (galería `spaceSvg`, calendario con ocupación, franjas, motivo/invitados, pago y pase QR), Mis
  reservas, Más, Agenda, Servicios (pedido y calificación), Paquetes y delivery, Visitas, Llamando a portería,
  Reportar a seguridad, Cámaras y cámara en vivo, Mi perfil con «Avisos que querés recibir». «Lo que viene» de Inicio
  usa `/agenda`.
- **Web**: paneles de Agenda (en Publicaciones), Seguridad e incidentes (en Accesos) y Portería + catálogo y pedidos
  de servicios (en Configuración).
- **Seed**: áreas con descripción y aforo del prototipo, agenda de 10 eventos, 6 servicios, pedido confirmado,
  paquetes P-4821/P-4790 y visita de Lucía Antelo para C-07.
- **Decisiones**:
  - Verde Toborochi y Rincón de los changos (accesos, filas de Más y «Changos registrados» del perfil) llegan en la fase 7.
  - La casilla «Agregar fotos reales del espacio» no está en la app: las fotos se cargan desde el panel web.
  - «Simular retiro en portería» llama al endpoint real de retiro del residente.
  - El prototipo admin no tiene vistas de agenda/servicios/incidentes: se agregaron como paneles dentro de páginas
    existentes, con los mismos componentes del panel.
  - Los selectores del prototipo se muestran como chips (no hay `<select>` nativo en la app).
  - «Cerrar sesión» al pie de Mi perfil (necesario en la app real; el prototipo no tiene sesión).


### Fase 7 ✅ — Verde Toborochi y Rincón de los changos (rama `feat/fase-7-verde-changos`)
- **Migración** `20261219000000_fase7_verde_changos`: `CarbonFactor` (especie y factor de captura configurable),
  `Tree` (árbol joven adoptable o grupo del inventario de adultos), `TreeAdoption`, `TreeCareLog` (cuidados,
  mediciones y bitácora), `KidProfile` (chango con consentimiento del adulto), `KidsContent` (videos, preguntas y
  normas), `KidsProgress` (puntos e insignias de la familia) y `Badge`.
- **API** (módulo `green`):
  - `GET /green`: captura estimada (`treeTotal`: inventario × factor + jóvenes a 5 kg/año), por área, mes a mes y
    solar evitado del año a partir de las lecturas del EMS × factor de emisión del sitio.
  - Árbol: ficha, adoptar (sólo con un chango registrado; agenda el riego a los 2 días), regar (una vez por día),
    hojarasca, revisar hojas, medir altura y foto (subida con `/files`). Sólo la familia guardiana registra cuidados.
  - Changos: registro con consentimiento (texto y fecha guardados y auditados), revocación, modo changuitos/jóvenes,
    respuesta del quiz validada en el servidor (la app no recibe la respuesta) y puntos fijos por video, basura y
    memoria. Las insignias se entregan al llegar al puntaje y se avisan.
  - Administración: factores por especie, alta/baja de árboles y contenido educativo con validación por tipo.
- **App**: Verde Toborochi, ficha del árbol (carnet, cuidados, crecimiento, bitácora), Rincón de los changos, video
  animado, «¿Qué harías vos?»/«Reto ciudadano», «Separá la basura» y «Memoria del monte». Accesos Verde y Changos en
  Inicio y Más, ítem de captura al pie de Inicio y «Changos registrados» en Mi perfil.
- **Web**: paneles de especies y árboles, y de contenido del Rincón, dentro de Publicaciones.
- **Seed**: las 8 especies, el inventario y los 6 árboles jóvenes del prototipo; Sofía (7) y Mateo (13) con
  consentimiento, 140 puntos, insignias, 4 videos, 10 preguntas, 6 normas y la producción solar mensual de ejemplo
  (`SOLAR`) como lecturas agregadas.
- **Decisiones**:
  - Siempre se muestra que es una estimación y que no constituye créditos de carbono verificados; los factores
    son de ejemplo y configurables.
  - El registro del chango con consentimiento no está en el prototipo y lo exige la regla 6: sin un chango
    registrado, el Rincón muestra el formulario de consentimiento en lugar del contenido.
  - Las lecturas agregadas mensuales (intervalo > 60 min) no entran en los cálculos diarios del EMS.
  - Las escenas animadas se muestran estáticas en la app (sin las animaciones CSS del prototipo).

### Fase 8 — Prueba E2E ampliada y revisión visual final ✅

- **`scripts/smoke-test.mjs`** cubre todas las fases: **248 verificaciones** contra la API, el gateway OCPP y el
  cargador simulado. La sección «Cobertura completa» suma salud, perfil, organizaciones y condominios (alta),
  usuarios (alta, cambio de contraseña, cierre de sesión, membresía deshabilitada → 403 y rehabilitada), unidades y
  residentes (alta y baja), cargo manual, rechazo de pago, webhook firmado (firma inválida → 401, válida confirma),
  archivos (subida y descarga), foto de árbol, alta de cargador, comando `ENABLE`, falla/reparación, packs, tarifa,
  edición de publicaciones, áreas, servicios y agenda, aprobación de reserva, lectura de avisos, dispositivos,
  revocación de pases y módulos/ajustes del condominio. Las rutas `/internal/ocpp/*` se recorren con el simulador.
  `login()` respeta el límite de 10 intentos por minuto (espera y reintenta ante un 429; el límite no se relajó).
- **`scripts/compare-screens.mjs`**: se agregaron Pagar, Notificaciones, Cámara, Video, Quiz y Separá la basura.
  Se capturan **35 pantallas** (web en escritorio y móvil, app en 390×844), en claro y en oscuro, sin errores.
  Las diferencias que quedan son de datos reales (hora, montos, novedades) y de los controles propios del
  prototipo (selector de perfil y reloj simulado), que no forman parte del producto.
- **Correcciones**:
  - `PATCH /common-areas/:id` exigía `name` (usaba el DTO de alta): ahora usa `UpdateAreaDto` con todos los
    campos opcionales y se audita (`AREA_UPDATED`).
  - Quiz: alto de las opciones igual al prototipo.
- **Documentación**: README (funcionalidades y verificación), `docs/API.md` (rutas de las fases 5 a 7) y este plan.
