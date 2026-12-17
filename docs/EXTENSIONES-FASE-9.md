# Extensiones fases 9 a 15

Funciones nuevas aprobadas por el dueño del producto (17-12-2026) sobre la base cerrada en las fases 0–8
(`docs/PLAN-PARIDAD.md`). Reglas de diseño en `CLAUDE.md` §7.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Velatacuses | Singular «velatacú». Grupos «Velatacusito» (6–11, valor `changuito`) y «Velatacú grande» (12–17, valor `joven`) |
| Juego de principios | «Guardianes del monte» |
| Canal de videos | «La tele del velatacú»; proveedores YouTube, Vimeo y archivos propios (MP4) |
| Foto del paquete | Configurable por condominio (`settings.parcelPhotoRequired`), obligatoria por defecto |
| Emergencias | Bomberos 119, Policía 110, Ambulancia 118 (de ejemplo, editables); llamadas reales sin tono simulado |
| Mascotas | Módulo contratable `PETS`, dominio portado de KuraVet 0.3.0 (ADR 0004) |

## Fases

| Fase | Rama | Contenido | Depende de |
|---|---|---|---|
| 9 | `feat/fase-9-paqueteria-llamadas` | Paquetería con opciones y foto; contactos de emergencia con tono simulado | ✔ |
| 10 | `feat/fase-10-velatacuses` | Renombre de changos a velatacuses | ✔ |
| 11 | `feat/fase-11-servicios` | Categorías de servicios; sale paseo de mascotas | ✔ |
| 12 | `feat/fase-12-ecoresidente` | Verde Toborochi con dos pestañas y EcoResidente | ✔ |
| 13 | `feat/fase-13-velatacuses-juego-canal` | Guardianes del monte y La tele del velatacú | ✔ |
| 14 | `feat/fase-14-mascotas` | Módulo Mascotas (dueño) portado de KuraVet | ✔ |
| 15 | `feat/fase-15-navegacion` | Barra en dos filas con Cargar centrado | ✔ |

## Fase 9 — Paquetería y llamadas ✅
**Hecho:**
- `ParcelOption` (Qué llegó / Empresa, «Otro/Otra» con texto libre) por condominio; `Parcel.optionId` y `photoFileId`.
  La migración carga la lista y Bomberos 119 / Policía 110 / Ambulancia 118 en los condominios existentes.
- Foto del guardia: cámara o galería → JPEG 1280 px, calidad 0,7 (`apps/mobile/src/photo.ts`) → `files`.
  La foto queda **privada**: sólo se descarga con URL firmada que vence (24 h en la app, 7 días en el aviso),
  y la API sólo la entrega a personal y a la unidad del paquete. Tiene que subirla quien registra, del mismo condominio, y sirve para un solo paquete.
- `Condominium.parcelPhotoRequired` (por defecto sí): el guardia no registra sin foto; administración puede registrar
  desde el panel con foto opcional.
- Aviso push con empresa, descripción, código de retiro y la foto (`richContent.image`); al tocarlo abre la hoja del paquete.
- App residente: miniatura en cada paquete y foto real en la hoja «Retirar paquete».
- `EmergencyContact` + `CallSheet`: administración suena con tono de intercomunicador (`assets/sounds/ring.wav`, sintetizado) hasta
  colgar; bomberos, policía y ambulancia abren el marcador directo.
- Panel: «Opciones de paquetería» y foto obligatoria en Accesos; columna Foto con vista ampliada; «Contactos de emergencia» en Configuración.
- Pruebas: `file-sign.spec.ts`, `parcels.spec.ts` y 24 verificaciones nuevas en `smoke-test.mjs`.

**Pendiente:** teléfono real de administración en cada condominio (se carga desde Configuración). Requiere APK nueva
(`expo-audio`, `expo-image-manipulator`); en Expo Go ya funciona.

## Fase 10 — Velatacuses ✅
**Hecho:**
- Textos de app, panel, API, auditoría, seed, README y API.md: «changos» → «velatacuses», «chango» → «velatacú».
- Ruta `/(resident)/velatacuses`; `/(resident)/changos` redirige y el aviso viejo `screen: 'changos'` abre la pantalla nueva.
- Grupos de edad con `AUDIENCE_LABEL` / `AUDIENCE_NAME` en `packages/shared` («Velatacusitos 6–11», «Grandes 12–17»);
  los valores guardados siguen siendo `changuito`/`joven`.
- Consentimiento: texto nuevo para los registros nuevos; los ya dados conservan su texto original.
- Migración `fase10_velatacuses`: actualiza las palabras en contenido infantil, publicaciones, agenda y áreas ya cargadas.
**Pendiente:** —

## Fase 11 — Servicios por categoría ✅
**Hecho:**
- `ServiceCatalog.category` con las categorías fijas de `SERVICE_CATEGORIES` (shared): asistencia inmediata de electricista
  y plomero, mantenimiento y cambio de look, mantenimiento de muebles y equipos electrónicos, servicios del hogar.
- Migración `fase11_servicios_categorias`: desactiva (no borra) «Electricista y plomero» y «Paseo y baño de mascotas»
  y crea 9 ítems de ejemplo en las tres categorías nuevas en cada condominio con servicios.
- Asistencia inmediata: el pedido va sin fecha ni hora («Lo antes posible», `ServiceRequest.urgent`), avisa a
  administración (push + bandeja) y emite `service.urgent` en tiempo real.
- App: secciones por categoría, la urgente primero y en rojo, con su propia hoja «Pedir asistencia ahora».
- Panel (Configuración › Servicios): filtro y columna de categoría, categoría en el alta y marca «Urgente» en los pedidos.
- Pruebas: `services.spec.ts` y 6 verificaciones nuevas en el smoke.
**Pendiente:** proveedores y precios reales (los actuales son de ejemplo).

## Fase 12 — EcoResidente
**Hecho:**
- Modelos `EcoAction` (catálogo por condominio, factores CO₂e/agua/energía, puntos, tope diario, foto obligatoria),
  `EcoActionLog` (impacto calculado al registrar, estado y origen) y `EcoChallenge`; `Unit.ecoRankingOptIn`.
- 18 acciones de ejemplo en 5 categorías, creadas en forma diferida por la API (`ensureCatalog`).
- Reglas: no se registran fechas futuras ni de más de 31 días; hay tope por día; el autor corrige o borra
  durante 48 h; las acciones con foto quedan «Por validar» hasta que administración las revisa, con aviso push.
- Cada carga SMART CHARGE completada suma una acción «Vehículo eléctrico» con los km que rinde
  (`Condominium.ecoKmPerKwh`, por defecto 6).
- App: Verde con dos pestañas «Verde Toborochi | EcoResidente» (`?tab=eco`): Mi impacto, racha semanal, retos,
  ranking voluntario, impacto por categoría, historial y hoja «Registrá una acción».
- Panel: Comunicación → EcoResidente (pendientes con foto, registros por unidad y mes, CSV, retos y catálogo editable).
- Verde Toborochi muestra el aporte de EcoResidente aparte de árboles y solar.

**Pendiente:** factores reales (los actuales son de ejemplo; no son créditos de carbono).

## Fase 13 — Juego y canal
**Hecho:**
- `KidsContentKind` suma `PRINCIPIO` y `CANAL`; `KidsPrincipleAnswer` guarda cada situación resuelta, así los
  puntos no se repiten (+10 por acierto, +20 al completar la estación, insignia «Guardián del monte» al
  completar el sendero). La opción correcta no viaja a la app.
- 7 estaciones de ejemplo (3 situaciones cada una) en `apps/api/src/modules/green/kids-principles.ts`; la API las
  crea la primera vez que se abre el rincón (también en condominios ya desplegados).
- Canal: el panel pega el enlace y la API guarda sólo proveedor e id (`youtube.com/watch?v=`, `youtu.be/`,
  `/shorts/`, `vimeo.com/<n>`); listas, canales y otros sitios se rechazan. MP4 propio: sólo administración,
  hasta 50 MB, servido por partes (`Range`, 206) pa’ AVPlayer/ExoPlayer.
- App: tarjetas «Guardianes del monte» (`principios.tsx`, sendero de estaciones) y «La tele del velatacú»
  (`canal.tsx`). `src/SafeVideoPlayer.tsx`: WebView sin toques con página propia (YouTube IFrame API desde
  youtube-nocookie, Vimeo Player.js), controles de la app, capa propia al pausar/terminar, navegación
  bloqueada y sin ventanas nuevas; MP4 con expo-video. En la exportación web se usa `SafeVideoPlayer.web.tsx`.
- Panel: tipos «Estación» (editor de 3 a 5 situaciones, editable) y «Video del canal» (enlace o MP4, vista previa).

**Pendiente:** reemplazar los 2 videos de ejemplo del seed por los del condominio; revisar los términos de la API
de YouTube sobre controles propios antes de publicar. Requiere APK nueva (react-native-webview, expo-video).

## Fase 14 — Mascotas
**Hecho:**
- `ModuleKey` `PETS` (activable en Plataforma; queda activo donde ya estaba Comunidad). Modelos `Pet`,
  `PetVaccination`, `PetTreatment`/`PetDose`, `PetServiceItem`, `PetBooking`, `PetTip`/`PetTipRead`,
  `VetContact` y `Condominium.petRules`, todos con `condominiumId`.
- Reglas portadas de KuraVet en `apps/api/src/modules/pets/pets.ts` (con pruebas): estado de vacuna
  (al día, por vencer a 7 días, vencida, sin refuerzo), máquina de estados de la reserva (otro paso → 409; el
  residente cancela sólo solicitada o confirmada), hospedaje de 1 a 60 noches × precio calculado en la API, dosis
  generadas por la API (cada 4–168 h, 1–90 días, hasta 300) que se marcan desde 2 h antes.
- Cobro: «A mi cuenta» crea el cargo al finalizar; «Pagar ahora» crea el cargo al reservar (se paga en Pagos) y
  se anula si se cancela antes de pagar. Cada cambio avisa a la unidad (push + tiempo real).
- Recordatorios: vacunas por vencer a las 08:00 (La Paz) y dosis cada 15 min.
- Privacidad: la ficha de salud la ven la unidad y administración; portería ve nombre, especie, color y foto
  (`GET /pets/basic`, en el resultado del QR). Fotos y carnets quedan privados con URL firmada.
- App: Más → Mascotas (`app/(resident)/mascotas/`): emergencia arriba con veterinarias 24 h, mis mascotas,
  dosis de hoy, atajos, reservas; alta con foto; ficha Resumen | Vacunas | Tratamientos | Servicios; servicios
  y consejos. Panel: página Mascotas con Registro, Reservas, Servicios y proveedores, Consejos, Veterinarias y Normas.
- Ejemplo: 20 consejos (KuraVet en voseo + clima cruceño), 6 servicios, 2 veterinarias de ejemplo, Toby y Mishi en C-07.

**Pendiente:** veterinarias y precios reales; revisión veterinaria de los consejos antes de producción.

## Fase 15 — Navegación en dos filas
**Hecho:** `apps/mobile/src/TabBar.tsx` con fila 1 (Inicio, Pagos, Cargar centrado sólo con SMART_CHARGE, Reservar, Más con badge) y fila 2 (Verde, Servicios, Mascotas con PETS, Velatacuses con COMMUNITY; se oculta si queda vacía); la barra se esconde con el teclado; `Page` y `Screen` reservan su alto (`tabbar-size.ts`). Más ya no repite Verde, Velatacuses, Servicios ni Mascotas. Documentación de API actualizada.
**Pendiente:** —
