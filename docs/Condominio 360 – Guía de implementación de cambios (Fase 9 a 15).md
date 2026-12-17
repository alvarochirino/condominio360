# Condominio 360 – Guía de implementación de cambios (Fase 9 a 15)

Dec 17, 2026 · @Arq. Alvaro Chirino

## Diagnóstico

Los cambios caben en el repositorio `condominio360` sin reescribir nada: son 7 fases nuevas (9 a 15) sobre módulos que ya existen, más un módulo nuevo de Mascotas portado desde KuraVet 0.3.0. Revisé el repositorio en GitHub (último commit `9bd2b13`, fases 0–8 cerradas en `docs/PLAN-PARIDAD.md`) y el zip de KuraVet.

**Qué hay hoy y qué se toca en cada cambio**

| Cambio pedido | Dónde vive hoy | Qué hay que hacer | Base de datos |
| --- | --- | --- | --- |
| Paquetería: lista de opciones y foto del guardia | `apps/mobile/app/(guard)/parcels.tsx` (texto libre), `api/src/modules/parcels`, `web-admin/src/pages/Access.tsx` | Catálogo de descripciones administrable, foto con `expo-camera`/`expo-image-picker` (ya instalados), subir al módulo `files` y mostrarla en la app del residente y en el aviso | `Parcel.photoFileId`, `Parcel.categoryId`, tabla `ParcelCategory` |
| Llamar administración, bomberos, policía con tono | `more.tsx` + `CallGateSheet` en `src/community.tsx` | Generalizar la hoja de llamada en `CallSheet`, agregar contactos de emergencia configurables y tono simulado con `expo-audio` | Tabla `EmergencyContact` (portería sigue en `Condominium.gatePhone`) |
| Barra de navegación en dos filas | `app/(resident)/_layout.tsx` (Expo Router `Tabs`, 5 botones) | Reemplazar la barra por un componente `tabBar` propio: fila 1 Inicio, Pagos, Reservar, Más; fila 2 Verde, Servicios, Mascotas, Velatacuses; botón Cargar centrado | Ninguna |
| Verde Toborochi + EcoResidente | `verde.tsx`, `tree.tsx`, `api/src/modules/green` | Selector de dos pestañas dentro de la misma pantalla; EcoResidente nuevo con registro de acciones por residente | `EcoAction`, `EcoActionLog` |
| Changos → Velatacuses | 47 referencias en móvil, API, web y `packages/shared` | Renombrar textos visibles y la ruta; los valores internos de la base se mantienen | Ninguna (se mantienen `changuito`/`joven`) |
| Juego de principios ambientales | `changos.tsx`, `quiz.tsx`, `mem.tsx`, `waste.tsx` | Juego nuevo sin tocar los existentes | Nuevo `KidsContentKind` `PRINCIPIO` |
| Canal de videos curado | `KidsContent` tipo `VIDEO` (escenas animadas) | Nuevo tipo `CANAL` con proveedor YouTube/Vimeo/archivo propio, reproductor controlado en `react-native-webview` | `KidsContentKind` `CANAL` |
| Servicios: desglose de electricista y plomero | `services.tsx`, `ServiceCatalog` (seed línea 424) | Categorías: asistencia inmediata, mantenimiento y cambio de look, muebles y equipos electrónicos | `ServiceCatalog.category` |
| Mascotas (desde KuraVet) | No existe; hoy «Paseo y baño de mascotas» está en Servicios | Módulo `pets` nuevo con las funciones del dueño de mascota | 8 a 10 tablas nuevas |

**Qué trae KuraVet y qué sirve.** KuraVet es otra arquitectura: Fastify + SQL con políticas RLS por clínica, interfaz en JavaScript sin framework y acceso del dueño por código SMS. Condominio 360 es NestJS + Prisma con multi-tenencia por `condominiumId` y Expo. Por eso **no se copia código**: se portan el modelo de datos, las reglas de negocio y las pantallas del dueño (`web/js/04-app.js` y `04b-cuidado-app.js`, rutas `/api/app/*` de `docs/api.md`).

**Funciones del dueño en KuraVet, clasificadas para el condominio**

| Función del dueño (KuraVet) | Decisión | Motivo |
| --- | --- | --- |
| Mis mascotas y ficha (especie, raza, sexo, nacimiento, microchip, alergias, foto) | Entra en la fase 14 | Base de todo el módulo; además lo pide el registro por residente |
| Carnet de vacunas con estado (al día, por vencer, vencida) y recordatorio | Entra en la fase 14 | En KuraVet lo carga la clínica; aquí lo registra el residente con foto del carnet |
| Tratamientos con calendario de dosis y recordatorio | Entra en la fase 14 | Lo carga el residente a partir de la receta |
| Servicios: paseo, baño y corte, hospedaje, transporte (catálogo, reserva, estados) | Entra en la fase 14 | Reemplaza «Paseo y baño de mascotas»; los ofrecen proveedores que da de alta administración |
| Emergencia: hoja con veterinarias 24 h y llamada | Entra en la fase 14, simplificado | Directorio que carga administración; sin flujo de ambulancia propio |
| Consejos de alimentación, cuidado y recreación por especie y edad | Entra en la fase 14 | Biblioteca que administra el condominio |
| Tienda con carrito, delivery y stock | Fase posterior | Requiere inventario y pasarela; hoy no hay proveedor |
| Teleconsulta, laboratorio, planes y seguros, citas con clínica, traspaso y compartir historial | Futura fase Veterinaria | Dependen de una clínica que todavía no existe en el condominio |

Los campos que conviene sumar por ser un condominio, y que KuraVet no tiene, son la unidad de la mascota, el permiso o registro municipal si corresponde, y la foto para que portería la reconozca.

## Decisiones antes de empezar

Hay cinco decisiones que conviene dejar escritas en el repositorio antes de la primera fase, porque Claude Code las aplica en cada cambio.

1. **Ampliar CLAUDE.md.** La regla 1.3 dice «No inventes pantallas, campos ni textos que no estén en el prototipo». Todas estas funciones son nuevas, así que Claude Code se negaría o las dejaría a medias. Se agrega una sección «7. Extensiones aprobadas (fases 9–15)» que remite a esta guía y a un nuevo `docs/EXTENSIONES-FASE-9.md`. Las extensiones copian el estilo del prototipo (tokens, `kit.tsx`, `ui.tsx`, hojas y toasts), aunque no tengan pantalla en él.
2. **ADR 0004 – Módulo de mascotas.** Se porta el dominio de KuraVet (modelo y reglas) a NestJS + Prisma dentro de `apps/api/src/modules/pets`. No se integra la API de KuraVet ni su base. El acceso del residente es el JWT actual, no el código SMS. Cuando exista la veterinaria del condominio, se conectará a este mismo módulo.
3. **Módulo contratable `PETS`.** Se agrega `PETS` al enum `ModuleKey`, igual que `SMART_CHARGE`. Así cada condominio lo activa desde Plataforma, y la pestaña Mascotas sólo aparece si está activo (mismo criterio que Cargar hoy).
4. **Velatacuses: sólo textos y ruta.** Se cambian textos visibles, la ruta `/(resident)/changos` → `/(resident)/velatacuses`, el canal push y el nombre del componente. Los valores guardados en la base (`changuito`, `joven` en `KidsContent.audience` y `KidsProgress.mode`) se mantienen para no migrar datos; la app muestra la etiqueta nueva. Antes de ejecutar, confirmá la forma en singular («Registrá a tu velatacú», «Nombre del velatacú») y cómo se llamará cada grupo de edad.
5. **Videos de YouTube: control parcial.** YouTube no permite desactivar del todo los videos relacionados del reproductor incrustado; desde 2018 el parámetro `rel=0` sólo los limita al mismo canal ([Discourse](https://meta.discourse.org/t/passing-through-rel-0-on-youtube-embeddings/62334/6)). La solución es un reproductor propio dentro de un WebView que detecta el fin del video, lo detiene y tapa el reproductor con una pantalla del condominio, además de bloquear toda navegación fuera del video. El control total sólo se logra con archivos propios (MP4 subidos por administración) reproducidos con `expo-video`; la guía deja ambos proveedores.

**Orden de fases y por qué.** Primero lo que menos riesgo tiene y desbloquea a lo demás: la barra de navegación necesita que existan las rutas Verde, Servicios, Mascotas y Velatacuses, y el renombre de changos toca muchos archivos, así que va solo y temprano.

| Fase | Rama | Contenido | Depende de |
| --- | --- | --- | --- |
| 9 | `feat/fase-9-paqueteria-llamadas` | Paquetería con lista y foto; llamadas de emergencia con tono | — |
| 10 | `feat/fase-10-velatacuses` | Renombre de changos a velatacuses | — |
| 11 | `feat/fase-11-servicios` | Categorías de servicios; se retira paseo de mascotas | — |
| 12 | `feat/fase-12-ecoresidente` | Verde Toborochi con dos pestañas y EcoResidente | — |
| 13 | `feat/fase-13-velatacuses-juego-canal` | Juego de principios ambientales y canal de videos | 10 |
| 14 | `feat/fase-14-mascotas` | Módulo Mascotas (dueño) portado de KuraVet | 11 |
| 15 | `feat/fase-15-navegacion` | Barra en dos filas con Cargar centrado; prueba E2E ampliada | 9–14 |

## Preparación en Visual Studio Code

Se trabaja igual que en las fases 0–8: una rama por fase, un prompt por fase en el panel de Claude Code y verificación antes de cada commit (CLAUDE.md §5).

1. **Actualizá tu copia local.** En la terminal de VS Code (`Ctrl+ñ`), dentro de la carpeta `condominio360`:

   ```bash
   git checkout main && git pull
   npm ci
   ```
2. **Copiá KuraVet como referencia, fuera del build.** Descomprimí `kuravet-0.3.0.zip` en `referencias/kuravet-0.3.0/` dentro del repositorio y agregá `referencias/` al `.gitignore`. Así Claude Code puede leer `docs/api.md`, `api/db/migraciones/*.sql` y `web/js/04-app.js` sin que entren al monorepo ni a los workspaces de npm.
3. **Levantá la base y los servicios.** Con Docker Desktop abierto:

   ```bash
   docker compose -f infra/docker-compose.yml up -d db minio minio-init
   npm run db:migrate && npm run db:seed
   npm run dev:api      # terminal 1
   npm run dev:web      # terminal 2
   npm run dev:mobile   # terminal 3 (Expo Go o emulador)
   ```

   MinIO hace falta desde la fase 9 porque las fotos de paquetes y mascotas se guardan con el módulo `files`.
4. **Instalá las dependencias nuevas de la app** (una sola vez, desde `apps/mobile`), con `npx expo install` para que respete la versión del SDK 54:

   ```bash
   cd apps/mobile
   npx expo install react-native-webview expo-audio expo-video
   cd ../..
   ```

   `expo-camera` y `expo-image-picker` ya están instalados. `react-native-webview` y `expo-audio` piden un nuevo build de desarrollo o APK (no basta una actualización OTA).
5. **Abrí Claude Code** (extensión de VS Code) y pegá el prompt de preparación de abajo. Después, una fase por vez.

**Prompt de preparación (rama `chore/extensiones-fase-9`)**

```text
Leé CLAUDE.md, docs/PLAN-PARIDAD.md y docs/ARQUITECTURA.md. Rama chore/extensiones-fase-9.
1. Agregá a CLAUDE.md la sección «7. Extensiones aprobadas (fases 9–15)»: estas funciones no están en el
   prototipo y están aprobadas por el dueño del producto; se diseñan con los mismos tokens, componentes de
   src/kit.tsx y src/ui.tsx, hojas, toasts, voseo y léxico camba. Las reglas de seguridad, roles,
   condominiumId, auditoría, pruebas y verificación §5 siguen igual. Remití a docs/EXTENSIONES-FASE-9.md.
2. Creá docs/EXTENSIONES-FASE-9.md con la tabla de fases 9 a 15 (rama, contenido, dependencias) y una
   sección por fase con «Hecho / Pendiente», vacía.
3. Creá docs/adr/0004-modulo-mascotas.md: se porta el dominio del dueño de mascotas de KuraVet 0.3.0
   (referencias/kuravet-0.3.0, sólo lectura) a NestJS + Prisma en apps/api/src/modules/pets; no se usa
   la API ni la base de KuraVet; acceso con el JWT del residente; nuevo ModuleKey PETS; la veterinaria
   del condominio será una fase futura sobre el mismo módulo.
4. Agregá referencias/ al .gitignore. No cambies código. Abrí el PR.
```

## Fases con prompts para Claude Code

Cada fase se pega completa en el panel de Claude Code, en su propia rama. Al terminar, revisá en Expo Go y en el panel web, mirá el PR y recién después pasá a la siguiente.

### Fase 9 — Paquetería con lista y foto; llamadas de emergencia

Resultado: el guardia elige la descripción y la empresa de una lista, saca una foto del paquete y el residente recibe el aviso con los datos y la foto. En Más aparecen Administración, Bomberos y Policía con la misma hoja de llamada de portería.

```text
Leé CLAUDE.md (incluida la sección 7) y docs/EXTENSIONES-FASE-9.md. Rama feat/fase-9-paqueteria-llamadas.

A. Paquetería
1. Prisma: modelo ParcelOption { id, condominiumId, kind (enum ParcelOptionKind: DESCRIPCION | EMPRESA),
   label, icon?, sortOrder, active } y en Parcel los campos optionId? (descripción elegida) y photoFileId?
   (relación con FileObject). Migración con npm run db:migrate -- --name paqueteria_opciones_foto.
2. seed.ts: descripciones (Sobre o documento, Caja pequeña, Caja mediana, Caja grande, Bolsa, Comida o
   delivery, Medicamentos, Frágil, Otro) y empresas (DHL, PedidosYa, Yaigo, Correos de Bolivia, Encomienda
   de flota, Particular, Otra). «Otro/Otra» habilita el texto libre.
3. API parcels: GET /parcels/options (todos los roles del condominio); POST/PATCH /parcels/options
   (ADMINISTRADOR, ORG_ADMIN) con DTO validado y auditoría. CreateParcelDto acepta optionId, carrier,
   description (sólo si la opción es Otro) y photoFileId. Verificá que el FileObject sea del mismo
   condominio y que lo haya subido el usuario que registra. Si Condominium.settings.parcelPhotoRequired
   (por defecto true) falta la foto → 400.
4. Módulo files: confirmá que GUARDIA puede subir y que GET /files/:id deja ver la foto de un paquete
   sólo a personal del condominio y a residentes de la unidad del paquete. Si no es así, agregá esa regla
   con prueba. Comprimí en la app a 1280 px de lado mayor, JPEG 0,7, antes de subir.
5. Aviso: notifications.toUnit incluye empresa, descripción, código de retiro, parcelId y la URL de la
   foto en data; el toque abre /(resident)/parcels con ese paquete. Si el canal push admite imagen, adjuntala.
6. App guardia (app/(guard)/parcels.tsx): unidad → descripción con chips desde /parcels/options →
   empresa con chips → botón «Sacar foto» con expo-camera (o galería con expo-image-picker) y vista previa
   con «Repetir» → «Registrar y avisar». La lista de «En portería» muestra la miniatura.
7. App residente (parcels.tsx): miniatura en cada paquete, toque = foto completa en una hoja, con
   empresa, descripción, hora y guardia que recibió.
8. Web (pages/Access.tsx): columna de foto en Recepción de paquetes, selector de opciones en el alta
   y un panel «Opciones de paquetería» (agregar, ordenar, activar/desactivar) en Configuración.

B. Llamadas
9. Prisma: EmergencyContact { id, condominiumId, kind (ADMINISTRACION | BOMBEROS | POLICIA | AMBULANCIA |
   OTRO), label, phone, sortOrder, active }. seed: Administración (teléfono de ejemplo), Bomberos 119,
   Policía 110, Ambulancia 118.
10. API: GET /condominiums/current/contacts (todos), CRUD para ADMINISTRADOR/ORG_ADMIN con auditoría.
11. App: generalizá CallGateSheet en CallSheet({ label, phone, kind }) en src/community.tsx y usá la
   misma hoja para portería. En more.tsx, debajo de «Portería 24 horas», una tarjeta por contacto con
   el mismo diseño y botón «Llamar».
12. Tono: con expo-audio reproducí un tono de llamada (assets/sounds/ring.mp3, libre de derechos) en bucle
   mientras la hoja muestra «Llamando a…», sólo para portería y administración cuando la llamada es
   simulada (intercomunicador). Para Bomberos, Policía y Ambulancia NO se simula: el botón abre tel:
   de inmediato, sin espera. Detén el tono al colgar o al cerrar la hoja.
13. Web: panel «Contactos de emergencia» en Configuración.
14. Pruebas: opciones por condominio, foto ajena rechazada, residente de otra unidad no ve la foto.
   Ampliá scripts/smoke-test.mjs. Verificá con CLAUDE.md §5, marcá la fase y abrí el PR.
```

### Fase 10 — De changos a velatacuses

Resultado: en toda la app, el panel y los avisos dice velatacuses; nada cambia de funcionamiento.

```text
Rama feat/fase-10-velatacuses. Renombrá «changos» por «velatacuses» (singular: <CONFIRMAR>) en todos los
textos visibles: apps/mobile, apps/web-admin, mensajes de error y avisos de apps/api, textos de auditoría
(platform/audit-text.ts) y KIDS_CONSENT (nueva versión del texto: los consentimientos ya dados quedan con su
texto original). Buscá con: grep -rni "chango" apps packages --include=*.ts --include=*.tsx.
- Ruta: app/(resident)/changos.tsx → velatacuses.tsx; actualizá _layout.tsx, more.tsx, index.tsx,
  tree.tsx y packages/shared/src/push.ts (canal y ruta) con su prueba. Mantené una redirección desde
  /changos por los avisos viejos.
- No cambies valores guardados: KidsContent.audience y KidsProgress.mode siguen siendo changuito/joven;
  creá un mapa de etiquetas en packages/shared (AUDIENCE_LABEL) y usalo en app y web.
- «Rincón de los changos» pasa a «Rincón de los velatacuses».
Verificá con CLAUDE.md §5 y compare-screens; abrí el PR.
```

### Fase 11 — Servicios pa’ tu casa con categorías

Resultado: «Electricista y plomero» se divide en tres grupos y lo demás queda igual. «Paseo y baño de mascotas» sale de aquí y pasa a Mascotas en la fase 14.

```text
Rama feat/fase-11-servicios.
1. Prisma: ServiceCatalog.category String? y enum o tabla ServiceCategory { id, condominiumId, key, label,
   icon, sortOrder } con: asistencia_inmediata «Asistencia inmediata de electricista y plomero»,
   mantenimiento_look «Mantenimiento y cambio de look», muebles_equipos «Mantenimiento de muebles y
   equipos electrónicos», hogar «Servicios del hogar» (lavandería, limpieza, jardinería y los demás actuales).
2. Migración de datos: el ítem «Electricista y plomero» se reemplaza por ítems dentro de las tres
   categorías nuevas (ej. Corte de luz o cortocircuito, Fuga de agua, Destape; Pintura, Cambio de
   luminarias, Grifería; Reparación de muebles, Aire acondicionado, Electrodomésticos). Las solicitudes
   viejas siguen apuntando a su ítem (desactivado, no borrado). «Paseo y baño de mascotas» se desactiva.
3. Asistencia inmediata: campo urgent=true que oculta fecha y hora y envía «Lo antes posible»; avisa a
   administración por push y realtime.
4. App services.tsx: secciones por categoría (mismo Item y Sec de kit.tsx), la de asistencia inmediata
   primero y con acento de urgencia.
5. Web (Community.tsx, GateAndServicesPanel): columna y filtro de categoría, alta con categoría,
   marca de urgente en solicitudes.
Pruebas, CLAUDE.md §5, PR.
```

### Fase 12 — Verde Toborochi con EcoResidente

Resultado: la pantalla Verde tiene arriba un selector de dos botones, «Verde Toborochi» (lo actual, sin cambios) y «EcoResidente» (nuevo). EcoResidente se entrega en dos iteraciones para poder probarlo con residentes antes de sumar retos y ranking.

**Funcionalidades de EcoResidente, en orden de implementación**

| N.º | Función | Qué hace | Iteración |
| --- | --- | --- | --- |
| 1 | Registrar acción | Elegir categoría y acción, cantidad, fecha y foto opcional | 1 |
| 2 | Mi impacto | Puntos, kg CO₂e evitados estimados, agua y energía ahorradas, racha semanal | 1 |
| 3 | Historial | Acciones por mes, editar o borrar dentro de 48 h | 1 |
| 4 | Aporte al condominio | Suma de EcoResidente en el resumen de Verde Toborochi, separada de árboles y solar | 1 |
| 5 | Retos del mes | Administración publica metas (ej. 200 kg de reciclaje en diciembre) con avance colectivo | 2 |
| 6 | Validación | Acciones de alto puntaje (cambio de equipos) requieren foto y aprobación de administración | 2 |
| 7 | Ranking por unidad | Voluntario: la unidad decide si aparece; si no, figura como «Unidad anónima» | 2 |
| 8 | Movilidad automática | Las cargas de SMART CHARGE se registran solas como movilidad eléctrica | 2 |

**Catálogo inicial de acciones (las 5 categorías pedidas)**

| Categoría | Acciones de ejemplo | Unidad de registro |
| --- | --- | --- |
| Separación de basura | Reciclables entregados, orgánicos compostados, pilas y electrónicos al punto limpio | kg |
| Ahorro energético | Lectura del medidor (consumo del mes frente al promedio), apagado de standby | kWh |
| Conversión de equipos | Cambio a LED, aire acondicionado inverter, heladera eficiente, termotanque solar | equipo |
| Ahorro de agua | Reparación de fugas, aireadores, cosecha de lluvia, riego nocturno | litros o acción |
| Transporte sostenible | Viaje en micro, bicicleta, a pie, auto compartido, vehículo eléctrico | km |

Los factores de CO₂e por unidad son de ejemplo y configurables, igual que los de árboles: la interfaz dice «estimado» y nunca «crédito de carbono» (CLAUDE.md §6).

```text
Rama feat/fase-12-ecoresidente.
1. Prisma: EcoAction { id, condominiumId, category (enum EcoCategory: RESIDUOS | ENERGIA | EQUIPOS | AGUA |
   MOVILIDAD), key, label, unit, co2eKgPerUnit Float, waterLPerUnit?, energyWhPerUnit?, points, requiresProof
   Boolean, active, sortOrder } y EcoActionLog { id, condominiumId, unitId, userId, actionId, quantity Float,
   date String (AAAA-MM-DD), note?, photoFileId?, status (VALIDADO | PENDIENTE | RECHAZADO), source
   (MANUAL | SMART_CHARGE), createdAt }. Migración eco_residente. seed: catálogo de la tabla de la guía.
2. API en modules/green (EcoController, ruta /green/eco): GET actions; POST logs (valida cantidad > 0,
   fecha no futura y no más de 31 días atrás, límite diario por acción configurable); GET logs?mine;
   PATCH/DELETE logs/:id sólo el autor y dentro de 48 h; GET summary (mis totales, racha, por mes, total
   del condominio). Admin: CRUD de acciones. Los cálculos van en una función pura eco.ts con prueba.
3. GET /green (resumen actual) suma ecoKgYear aparte de captureKgYear y solarAvoidedKg.
4. App verde.tsx: arriba un control segmentado «Verde Toborochi | EcoResidente» con el estilo de los
   segmentos del prototipo; la pestaña se lee de ?tab=eco para poder abrirla desde avisos e Inicio.
   «Verde Toborochi» renderiza el contenido actual sin cambios (movelo a un componente VerdeToborochi).
   «EcoResidente»: tarjeta Mi impacto (puntos, kg CO₂e, litros, kWh, racha), botón «Registrá una acción»
   que abre una hoja con las 5 categorías → acciones → cantidad, fecha, foto opcional; historial por mes.
5. Web Green.tsx: panel «EcoResidente» con catálogo editable (factores marcados «de ejemplo»),
   acciones registradas por unidad y mes, exportar CSV.
Iteración 2 (mismo PR sólo si la 1 ya está probada; si no, rama feat/fase-12b-ecoresidente-retos):
6. EcoChallenge { id, condominiumId, title, actionId?, category?, target, startDate, endDate } con avance
   colectivo; validación de acciones requiresProof (PENDIENTE → VALIDADO/RECHAZADO por administración,
   con aviso al residente); ranking opt-in por unidad (Unit.ecoRankingOptIn); al cerrar una ChargeSession
   COMPLETED crear un EcoActionLog source SMART_CHARGE (kWh → km con factor configurable).
Pruebas, CLAUDE.md §5, PR.
```

### Fase 13 — Velatacuses: juego de principios ambientales y canal de videos

Resultado: en el Rincón de los velatacuses se suman dos bloques nuevos, sin tocar videos animados, preguntas, normas, memoria ni clasificación de residuos que ya existen.

**Juego «Guardianes del monte» (nombre a confirmar).** Un sendero con una estación por principio ambiental. Cada estación presenta 3 a 5 situaciones de la vida en el condominio («Tu vecino quema hojas en el patio, ¿qué hacés?») con opciones; al acertar se explica por qué y se ganan puntos e insignias con el sistema actual (`KidsProgress`, `Badge`, `POST /kids/award`). Principios propuestos: reducir, reutilizar y reciclar; cuidar el agua; ahorrar energía; cuidar los árboles nativos (toborochi, cupesí, motacú); no quemar (chaqueo y humo); respetar a los animales; el espacio común es de todos. Administración edita las estaciones desde el panel.

**Canal de videos.** Nombre cruceño a elegir: «La tele del velatacú», «Cine pa’l velatacú» o «El canal del monte». Sólo muestra videos que administración eligió, por grupo de edad.

**Cómo se evita que se vean otros videos (YouTube y Vimeo)**

1. El video se reproduce en un `react-native-webview` con una página propia que carga el reproductor por su API (YouTube IFrame Player API desde `youtube-nocookie.com`, o Vimeo Player.js).
2. El WebView no recibe toques: se le pone `pointerEvents="none"` y la app dibuja sus propios botones (reproducir, pausa, adelantar 10 s, volver). Así el niño nunca toca el logo, el título ni las sugerencias de YouTube.
3. Al terminar (estado `ENDED`) o al pausar, la página avisa a la app con `postMessage` y la app tapa el reproductor con una pantalla propia: «¡Ya terminamos! Mirá otro del canal», con la lista curada.
4. `onShouldStartLoadWithRequest` bloquea cualquier navegación fuera de la página del reproductor, y `setSupportMultipleWindows={false}` impide abrir ventanas nuevas.
5. La alternativa sin ninguna dependencia de terceros: administración sube el MP4 (S3/MinIO) y se reproduce con `expo-video`. Es la única forma con control total, y conviene para el contenido propio del condominio.

Antes de publicar, revisá los términos de los servicios de API de YouTube sobre controles propios y superposiciones sobre el reproductor.

```text
Rama feat/fase-13-velatacuses-juego-canal.
1. Prisma: agregá a KidsContentKind los valores PRINCIPIO y CANAL. Migración kids_principios_canal.
   PRINCIPIO.data = { icon, color, intro, situaciones: [{ texto, escena?, opciones: string[], correcta,
   explica }] }. CANAL.data = { provider: 'youtube' | 'vimeo' | 'archivo', videoId?, fileId?, duracionSeg,
   miniaturaFileId? }. Ampliá checkContent en green.controller.ts con estas validaciones y pruebas.
2. API: POST/PATCH /kids/content acepta los dos tipos (sólo ADMINISTRADOR/ORG_ADMIN). Para CANAL el
   panel envía la URL y la API extrae y valida el id: sólo youtube.com/watch?v=, youtu.be/, vimeo.com/<n>
   o un FileObject de video del condominio. Rechazá listas, canales y cualquier otro dominio.
   POST /kids/principios/:id/answer suma puntos con la misma lógica de quiz/:id/answer (sin repetir puntos
   por la misma situación). Todo requiere velatacú registrado con consentimiento (regla actual).
3. App: en velatacuses.tsx dos tarjetas nuevas al final: «Guardianes del monte» → principios.tsx
   (sendero de estaciones, situación por situación, explicación, puntos e insignia al completar) y
   «<nombre del canal>» → canal.tsx (grilla de miniaturas filtrada por modo de edad).
4. src/SafeVideoPlayer.tsx: componente con provider youtube/vimeo/archivo. youtube y vimeo: WebView con
   source.html propio y baseUrl https del dominio de la API (YouTube exige un origen válido); player con
   enablejsapi=1, rel=0, playsinline=1, controls=0, fs=0, iv_load_policy=3, disablekb=1, origin=<dominio>;
   Vimeo con title=0, byline=0, portrait=0, dnt=1, controls=0. pointerEvents="none" en el WebView,
   controles propios por injectJavaScript, postMessage en ENDED/PAUSED, capa propia que tapa el
   reproductor en esos estados, onShouldStartLoadWithRequest que sólo permite la página inicial y los
   dominios del reproductor, setSupportMultipleWindows={false}, allowsInlineMediaPlayback.
   archivo: expo-video con controles nativos.
5. Web Green.tsx (KidsContentPanel): formularios para PRINCIPIO (estaciones y situaciones) y CANAL
   (pegar URL, vista previa con el mismo reproductor, grupo de edad, orden, activo).
6. seed: 7 estaciones de principios con 3 situaciones cada una y 2 videos de ejemplo marcados «de ejemplo».
Pruebas, CLAUDE.md §5, PR.
```

### Fase 14 — Módulo Mascotas (dueño), portado de KuraVet

Resultado: cada residente registra sus mascotas en su unidad y desde la app maneja su carnet de vacunas, tratamientos, servicios (paseo, baño y corte, hospedaje, transporte), emergencias y consejos. Portería ve las mascotas de cada unidad con foto. Administración controla proveedores, precios, reservas, consejos, veterinarias de referencia y normas.

**Equivalencia de datos KuraVet → Condominio 360**

| KuraVet (`api/db/migraciones`) | Condominio 360 (Prisma) | Cambio principal |
| --- | --- | --- |
| `kv.propietarios` | `User` + `UnitResident` existentes | El dueño es el residente; sin código SMS |
| `kv.mascotas` | `Pet` | Se agregan `condominiumId`, `unitId`, `photoFileId`, `color`, `municipalRegistry` |
| `kv.vacunaciones` | `PetVaccination` | La carga el residente con foto del carnet; `vetName` en texto |
| `kv.tratamientos`, `kv.tratamiento_dosis` | `PetTreatment`, `PetDose` | Dosis generadas por la API; recordatorio con `@nestjs/schedule` (ya instalado) |
| `kv.catalogo` tipos hospedaje, paseo, transporte | `PetServiceItem` | Proveedor del condominio, no clínica; se suma baño y corte |
| `kv.ordenes`, `kv.orden_items` | `PetBooking` | Estados y precio calculado en la API |
| `kv.consejos`, `kv.consejos_enviados` | `PetTip`, `PetTipRead` | Biblioteca inicial: los 20 consejos de `004_cuidado_integral.sql` (línea 712) |
| `kv.clinicas` con emergencias 24 h | `VetContact` | Directorio de referencia que carga administración |

**Reglas de negocio que se conservan de KuraVet:** la app envía qué quiere reservar y la API calcula el precio (hospedaje por noche); los cambios de estado sólo siguen el flujo permitido y cualquier otro paso responde 409; una emergencia nunca espera un pago; el residente sólo marca dosis desde 2 horas antes de la hora prevista; los datos de una mascota los ve sólo su unidad, portería (ficha básica y foto) y administración.

```text
Leé docs/adr/0004-modulo-mascotas.md y, sólo como referencia, referencias/kuravet-0.3.0/docs/api.md,
api/db/migraciones/001, 003 y 004, api/src/routes/app-propietario.js, cuidado.js, servicios.js y
web/js/04-app.js y 04b-cuidado-app.js. No copies código: portá modelo y reglas a NestJS + Prisma.
Rama feat/fase-14-mascotas.
1. ModuleKey PETS (activable en Plataforma). Modelos con condominiumId e índices:
   Pet { unitId, ownerUserId, name, species (CANINO | FELINO | AVE | CONEJO | OTRO), breed?, sex?,
     sterilized?, birthDate?, microchip? @unique, allergies?, color?, municipalRegistry?, photoFileId?,
     active, createdAt }
   PetVaccination { petId, vaccine, appliedAt, nextAt?, remindDaysBefore (def. 7), vetName?, proofFileId? }
   PetTreatment { petId, name, dose, everyHours, startAt, days, notes?, closedAt? } y
   PetDose { treatmentId, dueAt, takenAt? } (la API genera las dosis al crear el tratamiento)
   PetServiceItem { kind (PASEO | BANO_CORTE | HOSPEDAJE | TRANSPORTE), name, provider, priceCents,
     period (UNICO | NOCHE), description?, active, sortOrder }
   PetBooking { petId, unitId, userId, itemId, startAt, endAt?, notes?, priceCents, status (SOLICITADA |
     CONFIRMADA | EN_CURSO | FINALIZADA | CANCELADA), billing (EXPENSAS | PAGO_AHORA), assignedTo?,
     report?, rating? }
   PetTip { kind (ALIMENTACION | CUIDADO | RECREACION), species?, minMonths?, maxMonths?, title, body,
     active } y PetTipRead { tipId, userId, helpful? }
   VetContact { name, phone, address?, is24h, sortOrder } y PetRules en Condominium.settings.petRules.
   Migración modulo_mascotas.
2. API apps/api/src/modules/pets con @RequireModule('PETS'):
   residente: GET/POST/PATCH /pets (sólo unidades propias), POST /pets/:id/photo, GET /pets/:id/card
   (ficha, vacunas con estado al_dia | por_vencer (7 días) | vencida | sin_refuerzo como en KuraVet,
   tratamientos, reservas); POST /pets/:id/vaccinations; POST /pets/:id/treatments; POST /pets/doses/:id
   (desde 2 h antes); GET /pets/services; POST /pets/bookings (precio en la API: noches × precio para
   HOSPEDAJE); POST /pets/bookings/:id/cancel (sólo SOLICITADA o CONFIRMADA); POST /pets/bookings/:id/rate;
   GET /pets/tips (por especie y edad) y POST /pets/tips/:id/read; GET /pets/vets.
   guardia: GET /pets?unitId= (nombre, especie, color, foto; sin salud).
   admin: CRUD de PetServiceItem, PetTip, VetContact y petRules; GET /pets/admin (por unidad, filtros,
   vacunas vencidas); PATCH /pets/bookings/:id con máquina de estados en una función pura con prueba.
   Cada cambio de reserva avisa a la unidad (push + realtime). Si billing = EXPENSAS, al FINALIZADA se
   crea un Charge en la cuenta de la unidad con el módulo finance existente; si PAGO_AHORA, se usa la
   hoja de pago actual (paySheet) y la reserva queda SOLICITADA hasta confirmarse el pago.
   Cron diario 08:00 America/La_Paz: recordatorio de vacunas por vencer; cron cada 15 min: dosis próximas.
   Auditoría en todas las escrituras.
3. packages/shared: tipos, esquemas Zod y métodos api.pets.* en createApiClient.
4. App, rutas app/(resident)/mascotas/: index.tsx (botón de emergencia arriba como el .sos de KuraVet,
   mis mascotas, atajos: Vacunas, Tratamientos, Paseo, Baño y corte, Hospedaje, Transporte, Consejos,
   Veterinarias, Normas; dosis de hoy), nueva.tsx (alta con foto), [id].tsx (pestañas Resumen | Vacunas |
   Tratamientos | Servicios), servicios.tsx (tipo, mascota, fecha u hora, noches, indicaciones, total,
   forma de pago), consejos.tsx. Emergencia: hoja con VetContact 24 h primero y CallSheet (tel: directo).
   Estilo: tokens y componentes del condominio; las ilustraciones de mascotas pueden portarse como SVG.
5. Guardia: en la ficha de unidad (scan.tsx o visits.tsx) una fila «Mascotas» con fotos.
6. Web: página Mascotas en el menú (module PETS) con pestañas Registro, Reservas, Servicios y
   proveedores, Consejos, Veterinarias y Normas.
7. Seed: 2 mascotas en la casa de demostración, 6 servicios de ejemplo (precios de ejemplo), 20 consejos
   adaptados de KuraVet (de «usted» a voseo), 2 veterinarias de ejemplo. Probá aislamiento: un residente
   no ve mascotas de otra unidad; guardia no ve salud. Ampliá smoke-test.mjs. CLAUDE.md §5, PR.
```

### Fase 15 — Barra de navegación en dos filas

Resultado: la barra flotante tiene dos filas y el botón Cargar queda centrado entre ambas.

```text
 Fila 1:  Inicio    Pagos    [ Cargar ]    Reservar    Más
 Fila 2:  Verde   Servicios   Mascotas   Velatacuses
```

```text
Rama feat/fase-15-navegacion.
1. Creá src/TabBar.tsx y pasalo a <Tabs tabBar={(p) => <TabBar {...p} />}> en app/(resident)/_layout.tsx,
   conservando estilo flotante (radio 26, borde, blur, sombra, insets inferiores) y la insignia de Más.
2. Fila 1: Inicio, Pagos, Reservar, Más, con el FAB Cargar (degradado CY_GRADIENT, 62 px) centrado
   horizontalmente y montado sobre el borde superior de la barra. Fila 2: Verde → /verde,
   Servicios → /services, Mascotas → /mascotas, Velatacuses → /velatacuses, con íconos leaf, serv,
   huella (nuevo en Icon) y kid.
3. Visibilidad por módulo: Cargar con SMART_CHARGE; Verde, Servicios y Velatacuses con COMMUNITY;
   Mascotas con PETS. Si falta Cargar, la fila 1 reparte 4 botones; si la fila 2 queda vacía, se oculta.
4. Exportá TAB_BAR_HEIGHT y usá esa constante en Page/Screen para el relleno inferior, así ningún
   contenido queda tapado. Etiquetas de 10–11 px, área táctil mínima 44 × 44, accessibilityLabel en cada botón.
5. Quitá de Más las entradas duplicadas (Verde Toborochi, Rincón de los velatacuses, Servicios) y
   dejá en Más el resto. Los atajos de Inicio quedan como están.
6. Probá en 360 × 640 (Android chico), 390 × 844 y en web, claro y oscuro; actualizá
   docs/capturas con compare-screens.mjs.
7. Cierre del bloque: ampliá scripts/smoke-test.mjs con los flujos de las fases 9–14, marcá todo en
   docs/EXTENSIONES-FASE-9.md y actualizá README y docs/API.md. CLAUDE.md §5, PR.
```

## Panel web: qué controla administración

Cada función nueva de la app tiene su contraparte en `apps/web-admin`, dentro de las páginas existentes salvo Mascotas, que es página nueva. Los permisos siguen el guard actual: escriben `ADMINISTRADOR` y `ORG_ADMIN`; `CONTADOR` ve los cargos de mascotas en Expensas; `GUARDIA` sólo usa la app.

| Función de la app | Página del panel | Qué controla administración | Fase |
| --- | --- | --- | --- |
| Paquetería con lista y foto | Accesos y paquetería; Configuración | Opciones de descripción y empresa, foto obligatoria sí o no, ver foto de cada paquete | 9 |
| Llamadas | Configuración | Contactos (Administración, Bomberos, Policía, Ambulancia, otros), orden y activo | 9 |
| Velatacuses | Publicaciones (KidsContentPanel) | Textos y contenido con el nombre nuevo | 10 |
| Servicios por categoría | Copropietarios › Portería y servicios | Categorías, ítems, proveedores, precios, solicitudes urgentes | 11 |
| EcoResidente | Publicaciones › Verde Toborochi | Catálogo de acciones y factores, registros por unidad, validación, retos, exportar CSV | 12 |
| Juego de principios | Publicaciones › Rincón de los velatacuses | Estaciones, situaciones, respuestas y explicaciones | 13 |
| Canal de videos | Publicaciones › Rincón de los velatacuses | Alta por URL o archivo, vista previa, grupo de edad, orden, activo | 13 |
| Mascotas | Mascotas (nueva, módulo PETS) | Registro por unidad, reservas y estados, proveedores y precios, consejos, veterinarias, normas | 14 |
| Módulo Mascotas por condominio | Plataforma | Activar o desactivar PETS | 14 |

**Lógica de negocio que no se rompe.** Todas las consultas nuevas filtran por `condominiumId` del contexto; los importes siguen en centavos de Bs; los cargos de mascotas a expensas usan el libro mayor y la imputación de pagos existentes (`finance/ledger.ts`), no un cálculo aparte; las fotos usan el módulo `files` con sus límites (JPEG/PNG/WebP, 8 MB); los avisos usan `NotificationsService` y los canales de `packages/shared/src/push.ts`; y cada escritura queda en `AuditLog` con su texto en `platform/audit-text.ts`.

## Verificación, riesgos y pendientes

Una fase se cierra sólo cuando pasa la verificación de CLAUDE.md §5 y la probaste vos en el teléfono; no apruebes un PR sólo porque Claude Code dice que terminó.

**Lista de control por fase**

- [ ] `npm run build:shared`, build y pruebas de la API, build del panel, `typecheck` de la app
- [ ] `node scripts/smoke-test.mjs` con API, gateway y simulador levantados
- [ ] `node scripts/compare-screens.mjs` en claro y oscuro
- [ ] Prueba manual en Expo Go o APK con un residente, un guardia y un administrador de demostración
- [ ] Un residente de otra unidad no ve fotos, mascotas ni registros ajenos
- [ ] La fase quedó marcada en `docs/EXTENSIONES-FASE-9.md`

**Riesgos**

| Riesgo | Efecto | Cómo se maneja |
| --- | --- | --- |
| Videos de YouTube | Pueden aparecer sugerencias si cambia el reproductor de YouTube | WebView sin toques, capa propia al terminar o pausar; para control total, MP4 propios con `expo-video` |
| Dependencias nativas nuevas (`react-native-webview`, `expo-audio`, `expo-video`) | No llegan por actualización OTA | Nuevo build de desarrollo y nueva APK (ver `docs/PASO-A-PASO-APK-FIREBASE.md`) |
| Barra de dos filas | Ocupa unos 55 px más y puede tapar contenido | Constante `TAB_BAR_HEIGHT` y prueba en 360 × 640 |
| Fotos de paquetes y mascotas | Más almacenamiento en MinIO o S3 | Compresión a 1280 px y política de retención (ej. fotos de paquetes entregados, 90 días) |
| Factores de EcoResidente | Cifras que se leen como oficiales | Etiqueta «estimado» y «valores de ejemplo»; nunca «crédito de carbono» |
| Datos de salud de mascotas cargados por el residente | Errores en fechas de vacunas | Foto del carnet como respaldo; la futura veterinaria podrá validar |
| Llamadas de emergencia | Un tono simulado retrasaría la llamada real | Bomberos, Policía y Ambulancia abren `tel:` sin simulación |
| Manuales con capturas (Drive) | Quedan desactualizados por la nueva barra y pantallas | Recapturar las pantallas cambiadas después de la fase 15 |

**Pendientes por confirmar antes de ejecutar**

- Forma en singular de velatacuses y nombre de los dos grupos de edad (hoy «changuito» 6–11 y «joven» 12–17).
- Nombre del juego («Guardianes del monte») y del canal de videos.
- Si los videos serán de YouTube o Vimeo, o si administración subirá archivos propios.
- Teléfono real de administración y números de emergencia que se cargan por defecto (Bomberos 119, Policía 110 y Ambulancia 118 según [Smartraveller](https://smartraveller.gov.au/destinations/americas/bolivia); conviene confirmarlos con la Policía y los bomberos de Santa Cruz).
- Proveedores y precios reales de los servicios de mascotas y de las nuevas categorías de Servicios.
- Si la foto del paquete es obligatoria en todos los condominios o configurable.

## Fuentes

- Repositorio [alvarochirino/condominio360](https://github.com/alvarochirino/condominio360), commit `9bd2b13`: `CLAUDE.md`, `docs/PLAN-PARIDAD.md`, `apps/api/prisma/schema.prisma`, `apps/mobile/app/(resident)/_layout.tsx`, `more.tsx`, `(guard)/parcels.tsx`, `services.tsx`, `verde.tsx`, `changos.tsx`, `apps/api/src/modules/parcels`, `green`, `community`, `files`.
- KuraVet 0.3.0 (`kuravet-0.3.0.zip`): `README.md`, `docs/api.md`, `api/db/migraciones/001`–`004`, `api/src/routes/app-propietario.js`, `web/js/04-app.js`, `04b-cuidado-app.js`.
- Cambio del parámetro `rel` de YouTube: [Discourse Meta](https://meta.discourse.org/t/passing-through-rel-0-on-youtube-embeddings/62334/6).
- Números de emergencia de Bolivia: [Smartraveller](https://smartraveller.gov.au/destinations/americas/bolivia).
