# APK instalable con notificaciones push (Firebase)

**Versión 2.** Revisada contra `main` después de las 8 fases y del despliegue en Railway. Reemplaza la versión anterior.

Objetivo: un **APK instalable**, sin Play Store, que se conecta a la **demo publicada en Railway** y recibe notificaciones push. Con eso se muestra en vivo la comunicación entre el sistema web y la app.

## 1. Cómo viaja una notificación

```
Panel web (acción) → API en Railway → NotificationsService → Expo Push API → Firebase (FCM v1) → teléfono
                                    └→ tiempo real (Socket.IO) → app abierta: se actualiza la pantalla
App (expo-notifications) → token del teléfono → POST /notifications/devices → tabla DeviceToken
```

## 2. Estado actual (revisado en `main`)

| Pieza | Estado | Qué falta |
|---|---|---|
| La API envía push y respeta las preferencias de avisos (`NotificationPreference`) | ✅ | Hecho: `condominiumId`, `channelId` y prioridad alta en cada push; `DELETE /notifications/devices/:token`; `POST /notifications/test` |
| La app pide permiso y registra el token (`src/push.ts`, al iniciar sesión) | ✅ | `projectId` fijo en `app.config.ts` (falta completar el valor de `eas init`); token guardado y dado de baja al cerrar sesión |
| Abrir la pantalla al tocar la notificación | ✅ | `pushRoute` en `packages/shared/src/push.ts` + `src/notify.ts` |
| Ícono de notificación y canales | ✅ | `assets/notification-icon.png` (`scripts/gen-notification-icon.mjs`) y 7 canales |
| `google-services.json` | ❌ | Lo descargás de Firebase (sección 3.3) |
| `eas.json` | ✅ | `preview` y `development` = APK contra la API demo; `production` = AAB |
| API con HTTPS | ✅ Railway | No hace falta habilitar HTTP sin cifrar en Android |

## 3. Pasos que hacés vos, en este orden

### 3.1 Railway: que la API pueda enviar avisos
- **Verificá tu cuenta de Railway.** En la prueba limitada de una cuenta sin verificar, la salida a internet está restringida, y la API necesita llamar a `exp.host` para enviar los push.
- Anotá la URL pública de la API demo, por ejemplo `https://demo-api.<tu-dominio>`. Comprobá que responde abriendo `https://demo-api.<tu-dominio>/api/v1/health` en el navegador.

### 3.2 Expo (EAS)
```bash
npm i -g eas-cli
cd apps/mobile
eas login
eas init            # elegí "crear proyecto": te muestra el projectId (un UUID)
```
Guardá el **projectId**: se lo pasás a Claude en el prompt.

### 3.3 Firebase
1. En https://console.firebase.google.com → **Agregar proyecto** → `condominio360`. Analytics no hace falta.
2. **Agregar app → Android**, con el nombre de paquete **`bo.arqplan.condominio360`** escrito exactamente así.
3. Descargá **`google-services.json`** y copialo a `apps/mobile/google-services.json`. Se puede subir al repositorio: identifica la app y no es secreto.
4. **Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada**. Se descarga un JSON **secreto**: guardalo **fuera** del repositorio.
5. Subí esa clave a Expo:
   ```bash
   cd apps/mobile
   eas credentials -p android
   # → production (o el perfil que te pregunte) → Google Service Account
   # → Manage your Google Service Account Key for Push Notifications (FCM V1) → Upload
   ```

## 4. Prompt para Claude Code

Reemplazá `<PROJECT_ID>` y `<URL_API_DEMO>`, por ejemplo `https://demo-api.midominio.com`. Pegalo con `google-services.json` ya copiado en `apps/mobile/`.

```
Leé CLAUDE.md y docs/MOVIL-APK-Y-PUSH.md. Rama feat/apk-push-firebase desde main.
NO cambies pantallas, estilos ni reglas de negocio: sólo push, configuración de build y APK.

1. apps/mobile/app.config.ts:
   - extra.eas.projectId = '<PROJECT_ID>' fijo (no depende de .env).
   - extra.apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '<URL_API_DEMO>/api/v1'.
   - android.googleServicesFile = './google-services.json'; android.versionCode = 1; version '1.0.0'.
   - Plugin expo-notifications con icon './assets/notification-icon.png' y color '#18764a'.
     Creá assets/notification-icon.png (96x96, silueta blanca sobre fondo transparente, a partir del ícono
     de la app) con un script en scripts/; no usar el ícono a color.
2. apps/mobile/eas.json: perfil "preview" = APK (android.buildType "apk", distribution "internal",
   EXPO_PUBLIC_API_URL "<URL_API_DEMO>/api/v1"); "production" = AAB con la URL de producción;
   "development" = developmentClient con APK. Sin usesCleartextTraffic (la API es HTTPS).
3. apps/mobile/src/push.ts y app/_layout.tsx:
   - Canales de Android: pagos, porteria, reservas, mantenimiento, carga, comunidad, avisos (default).
   - Mapa data.screen → ruta. Residente: payments→/(resident)/payments, charge→/(resident)/charge,
     parcels→/(resident)/parcels, visits→/(resident)/visits, reservations→/(resident)/reservations,
     maintenance→/(resident)/maintenance, services→/(resident)/services, agenda→/(resident)/agenda,
     changos→/(resident)/changos, security→/(resident)/notifications, announcements→/(resident).
     Guardia: visits y security→/(guard)/visits, parcels→/(guard)/parcels. finance se ignora (es del panel web).
   - Al tocar la notificación (también con la app cerrada: useLastNotificationResponse) navegar a la ruta;
     si data.condominiumId es de otra membresía, llamar selectMembership antes de navegar.
   - Con la app abierta: mostrar el toast del prototipo e invalidar las consultas de React Query
     (sin notificación duplicada).
   - addPushTokenListener para volver a registrar el token si cambia.
   - Si no hay projectId o falla el registro, mostrar el error en consola con un mensaje claro.
4. Cerrar sesión: nuevo DELETE /notifications/devices/:token en la API (sólo el dueño del token), método en
   packages/shared, y llamarlo en src/auth.tsx antes de api.auth.logout().
5. API NotificationsService.push: agregar condominiumId a data, channelId según data.screen (mismo mapa
   de canales), priority 'high'; registrar en el log los tickets con error. Pruebas unitarias del mapa.
6. scripts/push-test.mjs: con API_URL, correo y contraseña de un usuario, envía un aviso de prueba a sus
   dispositivos (endpoint POST /notifications/test sólo para ADMINISTRADOR o el propio usuario).
7. Documentá en docs/DESPLIEGUE.md: cómo generar el APK (sección 6 de este documento) y cómo probar.
Verificá con CLAUDE.md §5 (typecheck de la app incluido), probá `npx expo config --type public` y que
`npx expo export --platform android` compile. Abrí el PR. No subas la clave de la cuenta de servicio.
```

Revisá el PR, fusionalo en `main` y desplegá la API en Railway: el cambio del punto 4 y el 5 es del lado de la API.

## 5. Generar el APK

```bash
cd apps/mobile
eas build -p android --profile preview
```
- La primera vez pregunta *«Generate a new Android Keystore?»*: respondé **sí**. EAS la guarda y todas las versiones siguientes se firman con ella.
- En el plan gratuito de EAS la compilación puede esperar en cola. Al terminar te da un **enlace y un QR** para descargar el `.apk`.
- **Instalación en el teléfono:** abrí el enlace, descargá el APK y permití *«instalar apps de origen desconocido»* para el navegador. Si Play Protect avisa, elegí **Instalar de todas formas**.
- Android Studio **no hace falta** para esto. Sirve para ver errores con **Logcat** si la app se cierra, o para compilar localmente con `npx expo prebuild -p android` y `gradlew.bat assembleRelease`.

> **No pruebes las notificaciones con Expo Go**: en Android no recibe push remotos. Probá siempre con el APK.

## 6. Guion de demostración y prueba

Dos teléfonos (o uno, cambiando de usuario) y el panel web demo abierto. Contraseña de todos: `Demo2026!`.

| # | En el panel web o en la app | Qué tiene que pasar en el teléfono |
|---|---|---|
| 1 | Instalar el APK e ingresar con `residente@toborochi.bo` y aceptar el permiso | Se crea un registro en `DeviceToken` |
| 2 | Panel (`admin@toborochi.bo`) → Expensas → emitir el período | Llega «Nueva expensa emitida»; al tocarla se abre **Pagos** |
| 3 | La residente informa un pago; el contador lo confirma en el panel | Llega «Pago confirmado»; el saldo baja |
| 4 | Guardia en la app (`guardia@toborochi.bo`) registra un paquete para C-07 | Llega «Tenés un paquete…»; al tocarla se abre **Paquetes** |
| 5 | La residente crea un pase QR y el guardia lo escanea | Llega «Tu visita llegó» |
| 6 | La residente reporta a seguridad | Al **guardia** le llega la alerta; al tocarla se abre la **Bitácora** |
| 7 | Con la app abierta, emitir otro aviso | Aparece el toast, sin notificación duplicada |
| 8 | Cerrar sesión y repetir el paso 2 | No llega nada a ese teléfono |

## 7. Si algo no funciona

| Síntoma | Causa probable | Qué revisar |
|---|---|---|
| No se crea el registro en `DeviceToken` | Falta el `projectId` o no se dio el permiso | `extra.eas.projectId` en `app.config.ts`; permisos de la app en Android |
| El registro existe pero no llega nada | Falta la clave FCM v1 en Expo, o la API no tiene salida a internet | `eas credentials`; cuenta de Railway verificada; logs de la API («Fallo de envío push») |
| Error `InvalidCredentials` o `MismatchSenderId` | `google-services.json` de otro proyecto, o paquete distinto | El paquete debe ser `bo.arqplan.condominio360` en Firebase y en `app.config.ts` |
| La app no ingresa | URL de API incorrecta en el APK | `EXPO_PUBLIC_API_URL` del perfil `preview`; abrir `/api/v1/health` desde el navegador del teléfono |
| Cuadrado blanco en la barra de estado | Falta el ícono monocromo | `assets/notification-icon.png` |
| La compilación falla con «google-services.json not found» | El archivo no está en el repositorio | Subirlo a `apps/mobile/` y hacer commit antes de `eas build` |
