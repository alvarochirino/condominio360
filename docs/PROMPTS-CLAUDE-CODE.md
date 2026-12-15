# Instrucciones para Claude Code en Visual Studio Code

Abrí la carpeta del repositorio en VS Code, abrí el panel de Claude Code y pegá **una fase a la vez**.
Al terminar cada fase, revisá las capturas en `docs/capturas/` y probá en el navegador y en Expo Go antes de
aprobar el PR. Claude Code lee `CLAUDE.md` automáticamente.

---

## Fase 0 — Base visual idéntica

```
Leé CLAUDE.md y docs/PLAN-PARIDAD.md. Rama feat/fase-0-base-visual.
1. Web (apps/web-admin): reemplazá src/styles.css por el CSS del prototipo docs/prototipos/admin-v0.1.html
   (variables --bg, --panel, --soft, --line, --ink, --mute, --green, --leaf, --blue, --cyan, --sun, --red,
   --graph con light-dark, tipografías Plus Jakarta Sans e Inter, clases de panel, tablas, tags, botones,
   modal y toast). Usá ADMIN_TOKENS de packages/shared/src/design-tokens.ts.
2. Portá los íconos IC del prototipo como componente <Icon name=... /> y reemplazá lucide-react.
3. Móvil (apps/mobile): instalá @expo-google-fonts/plus-jakarta-sans y @expo-google-fonts/inter con
   `npx expo install`, cargalas en app/_layout.tsx y rehacé src/theme.ts con APP_TOKENS (claro/oscuro).
   Portá los íconos svgI del prototipo app-residente-v0.3.html a componentes react-native-svg.
   Rehacé src/ui.tsx (Card, Button, Chip, Sheet tipo bottom sheet, Toast) copiando medidas, radios y sombras.
4. Creá scripts/compare-screens.mjs con Playwright: abre cada prototipo y la implementación (web en
   localhost:5173, app con `expo export --platform web`), en 1400x900 y 390x844, claro y oscuro, y guarda
   las capturas lado a lado en docs/capturas/<pantalla>.png.
5. Ejecutá la verificación de CLAUDE.md §5, mostrame las capturas y abrí el PR.
```

## Fase 1 — Marco del panel y Control Room

```
Rama feat/fase-1-control-room. Implementá W0 y W1 de docs/PLAN-PARIDAD.md copiando exactamente
renderNav, renderTop, kpi, flowBuild/flowUpdate, drawChart y "Novedades del día" del prototipo admin.
- El selector de perfil corporativo/local aparece sólo para ORG_ADMIN/SUPER_ADMIN.
- Los KPI salen de GET /dashboard/summary; las novedades de /audit y notificaciones.
- El flujo de potencia y la curva usan datos de sesiones EV reales y, para FV/BESS/red, un endpoint
  provisional /energy/live con proveedor simulado (se completa en la fase 4).
Verificá con CLAUDE.md §5 y abrí el PR.
```

## Fase 2 — Comunidad, expensas, áreas y accesos (web)

```
Rama feat/fase-2-comunidad. Implementá W2, W3, W4 y W5 de docs/PLAN-PARIDAD.md con la interfaz idéntica
al prototipo admin (Copropietarios y unidades, Estado de cuenta, Expensas y pagos por período, Emitir
expensas, Cuota extraordinaria, Cargos por concepto, Últimos movimientos, Áreas comunes con Reglamento por
área, Nueva reserva, Próximas reservas, Accesos con QR temporal, Recepción de paquetes, Registro de visitas).
Backend: cuota extraordinaria prorrateada por coeficiente (con prueba), agregados por concepto, campo rules y
fotos en CommonArea (migración), reserva creada por administración a nombre de una unidad.
Ampliá seed.ts con los datos del prototipo y smoke-test.mjs con estos flujos. Verificá y abrí el PR.
```

## Fase 3 — Movilidad eléctrica y mantenimiento (web)

```
Rama feat/fase-3-ev-mantenimiento. Implementá W6 y W8: vista "Movilidad eléctrica" idéntica (Cargadores,
Iniciar carga en <cargador>, Tarifas y políticas de uso, Sesiones recientes) y "Infraestructura y
mantenimiento" (Órdenes de trabajo, Inventario de activos). Backend: modelo ChargingPolicy (duración máxima,
tolerancia de reserva, tarifa por ocupación después de terminar, máximo de sesiones por unidad) aplicado en
SmartChargeService; modelo Asset y OT ligada a activo; la falla OCPP abre la OT sobre el activo del cargador.
Pruebas unitarias de las políticas. Verificá y abrí el PR.
```

## Fase 4 — Energía EMS, indicadores y plataforma (web)

```
Rama feat/fase-4-energia. Implementá W7, W9 y W10 y el punto C.1 de docs/PLAN-PARIDAD.md.
- Módulo SMART_ENERGY con EnergyProvider; SimulatedProvider reproduce la lógica del prototipo (curva solar,
  consumo del condominio, BESS, red, cargas EV, modos y corte de red) y guarda EnergyReading cada 5 min.
- Deja HuaweiFusionSolarProvider como interfaz con TODO documentado (no inventar endpoints del fabricante).
- Vistas idénticas: Gestión energética · EMS, Indicadores (con Comparación entre condominios para perfil
  corporativo) y Plataforma (Organizaciones y módulos contratados, Hoja de ruta, Auditoría).
Verificá y abrí el PR.
```

## Fase 5 — App: marco, Inicio, Pagos y Cargar

```
Rama feat/fase-5-app-nucleo. Implementá M0–M3 copiando del prototipo app-residente-v0.3.html: renderTabs con
fab "Cargar" e insignia, pila de pantallas, sheet(), toast()/note(), carrusel (carHtml, carInit, carGo,
slideArt, slidePic), evMini, Pagos con pendBreak y paySheet (QR interoperable, tarjeta, transferencia,
billetera, "¡Listo, pagado!"), Cargar con est(), sesBig + ringSvg, aviso "¡Ya está al 80 %!", Packs con sus
colores. Todo contra la API existente. Verificá con compare-screens (390x844 claro/oscuro) y abrí el PR.
```

## Fase 5.1 — Notificaciones push (Firebase) y APK

Seguí `docs/MOVIL-APK-Y-PUSH.md`: primero los pasos manuales (Expo, Firebase, credenciales) y después el prompt de la sección 6.

## Fase 6 — App: Reservar y Más

```
Rama feat/fase-6-app-comunidad. Implementá M4–M9: Reservar con galería (spacePic/spaceSvg), días y franjas
y pase para invitados; Agenda "Lo que viene" (GET /agenda); "Avisos que querés recibir"
(NotificationPreference y filtro en NotificationsService); Autorizar visita, Autorizar delivery (pase
DELIVERY), Retirar paquete, Llamando a portería (teléfono de portería en la configuración del condominio),
Reportar a seguridad (SecurityIncident, notifica a GUARDIA y ADMINISTRADOR); Mis pedidos y servicios con
calificación (ServiceCatalog, ServiceRequest); Cámaras con la interfaz camScene y proveedor simulado.
Agregá las vistas de administración correspondientes en la web. Verificá y abrí el PR.
```

## Fase 7 — Verde Toborochi y Rincón de los changos

```
Rama feat/fase-7-verde-changos. Implementá M10 y M11 idénticos al prototipo (treeArt, treeTotal, carnet,
cuidados, bitácora, mes a mes; videos vidScene, juegos quiz/memoria/residuos, normas, insignias, puntos).
Backend: Tree, TreeAdoption, TreeCareLog, CarbonFactor (configurable por especie) y KidsContent,
KidsProgress, Badge. Mostrá siempre "estimación, no es un crédito de carbono verificado". El acceso de un
menor requiere consentimiento registrado del adulto responsable. Panel web para cargar árboles y contenido.
Verificá y abrí el PR.
```

## Fase 8 — Cierre

```
Rama feat/fase-8-cierre. Ampliá scripts/smoke-test.mjs para cubrir todas las fases, corré compare-screens
en todas las pantallas (web y app, claro y oscuro), corregí toda diferencia visible y actualizá README,
docs/API.md y docs/PLAN-PARIDAD.md (todo en ✅). Abrí el PR.
```
