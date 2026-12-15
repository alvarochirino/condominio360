# App móvil: notificaciones push con Firebase y APK instalable

Guía para la **Fase 5.1**. Va después de terminar la fase 5 de `docs/PLAN-PARIDAD.md`: marco, Inicio, Pagos y Cargar. Una parte la hacés vos en consolas web: Firebase, Expo y llaves. El resto lo implementa Claude Code con el prompt del final.

## 1. Cómo viaja una notificación

```
API (NotificationsService) ──Expo Push API──▶ Firebase Cloud Messaging (FCM v1) ──▶ teléfono Android
                                          └──▶ Apple Push (APNs, cuando se publique en iOS) ──▶ iPhone
App (expo-notifications) ──token de push──▶ POST /notifications/devices ──▶ tabla DeviceToken
```

- **La API ya envía** push con `expo-server-sdk` cada vez que crea una notificación: expensas, pagos, visitas, paquetes, reservas, cargas y fallas. También borra los tokens vencidos.
- **La app ya pide permiso** y registra su token en `src/push.ts`. Falta configurar Firebase y el proyecto EAS.
- **Firebase es el transporte en Android.** Expo Push sólo entrega a FCM con tus credenciales de Firebase. Esto mismo sirve después para iPhone sin cambiar código.

> **Importante:** desde Expo SDK 53, **Expo Go no recibe notificaciones push remotas en Android**. Para probarlas hace falta un *development build* o un APK, como se explica abajo.

## 2. ¿Hace falta Android Studio?

**No es obligatorio, pero sirve.**

| Camino | Qué necesitás | Cuándo usarlo |
|---|---|---|
| **A. EAS Build, en la nube (recomendado)** | Cuenta gratuita en expo.dev y `npm i -g eas-cli` | Para generar el APK y compartirlo. Expo compila en sus servidores y guarda la llave de firma |
| **B. Compilación local con Android Studio** | Android Studio, que trae el SDK de Android y el JDK 17 | Para compilar en tu PC sin cola de espera, o para probar en el emulador |

Android Studio también aporta el **emulador** para probar sin teléfono y **Logcat** para ver errores de la app instalada.

## 3. Pasos que hacés vos, una sola vez

### 3.1 Proyecto en Expo (EAS)
```bash
npm i -g eas-cli
cd apps/mobile
eas login
eas init        # crea el proyecto y muestra el projectId
```
Copiá el `projectId` a `apps/mobile/.env` como `EAS_PROJECT_ID=...`. Sin ese id, la app no obtiene token de push (`src/push.ts`).

### 3.2 Firebase
1. En https://console.firebase.google.com, creá el proyecto **condominio360**.
2. Agregá una app **Android** con el paquete `bo.arqplan.condominio360` (el mismo de `app.config.ts`).
3. Descargá `google-services.json` y guardalo en `apps/mobile/google-services.json`. Identifica la app ante Firebase, no es una llave secreta, y la compilación lo necesita.
4. En **Configuración del proyecto › Cuentas de servicio**, generá una **clave privada** (archivo JSON). Esto **sí es secreto**: **no lo subas a GitHub**.
5. Subí esa clave a Expo:
   ```bash
   eas credentials -p android
   # Google Service Account › Manage your Google Service Account Key for Push Notifications (FCM V1) › Upload
   ```

### 3.3 API
En el `.env` de la API (y en el servidor), `EXPO_ACCESS_TOKEN` es opcional. Si en expo.dev activás la seguridad reforzada de push, generá un token de acceso y ponelo ahí.

## 4. Generar el APK

### Opción A: EAS en la nube
```bash
cd apps/mobile
eas build -p android --profile preview      # APK instalable (perfil "preview" de eas.json)
```
Al terminar, Expo te da un enlace y un QR para descargar el `.apk` e instalarlo en cualquier Android. La primera vez EAS crea la **llave de firma (keystore)** y la guarda. Las actualizaciones siempre tienen que firmarse con esa misma llave.

### Opción B: local con Android Studio (Windows)
```bash
cd apps/mobile
npx expo prebuild -p android --clean        # genera la carpeta android/ (no se sube a git)
cd android
gradlew.bat assembleRelease                 # APK en android/app/build/outputs/apk/release/
```
Para firmarlo con tu propia llave, creala una sola vez con `keytool`, que viene con el JDK de Android Studio, y guardala fuera del repositorio con copia de seguridad. Claude Code deja el procedimiento en `docs/DESPLIEGUE.md`.

### Probar en el teléfono con recarga en vivo (development build)
```bash
eas build -p android --profile development   # o, con Android Studio: npx expo run:android
npx expo start --dev-client
```

### Cuidado con la dirección de la API
- El teléfono **no** entiende `localhost`. Para probar en tu red, usá la IP de tu PC (`http://192.168.x.x:3000/api/v1`) o la API publicada con HTTPS.
- Android **bloquea HTTP sin cifrar** en los APK. Para probar contra tu PC hay que habilitarlo **sólo** en los perfiles `development` y `preview`. Producción siempre usa `https://`.

## 5. Probar las notificaciones
1. Instalá el APK, ingresá con `residente@toborochi.bo` y aceptá el permiso de notificaciones.
2. Verificá que el dispositivo quedó registrado: hay un registro nuevo en la tabla `DeviceToken`.
3. Desde el panel web, emití una expensa o registrá un paquete para la casa C-07: tiene que llegar la notificación.
4. Prueba rápida sin la app: https://expo.dev/notifications con el token guardado.
5. Tocá la notificación: la app debe abrir la pantalla indicada en `data.screen` (pagos, paquetes, carga, etc.).

## 6. Lo que encontró el análisis de la app actual (fase 4 + fase 5 en curso)

La lógica de negocio no cambia: estas son las piezas que hay que **ajustar** para que el push y el APK funcionen con lo que ya existe.

| # | Hallazgo | Consecuencia | Solución |
|---|---|---|---|
| 1 | `EAS_PROJECT_ID` se lee de `.env`, y `.env` está en `.gitignore` | En una compilación en la nube de EAS, el id no llega: `src/push.ts` sale sin token y **no llega ninguna notificación**, sin mostrar error | Escribir el `projectId` directo en `app.config.ts`, en `extra.eas.projectId` y `updates.url`. No es secreto |
| 2 | `google-services.json` no existe en el repo | EAS no lo encuentra y la compilación falla, o queda sin FCM | Versionarlo en `apps/mobile/` (no es secreto) o cargarlo como variable de archivo de EAS (`GOOGLE_SERVICES_JSON`) |
| 3 | El perfil `preview` apunta a `https://api.condominio360.bo`, que todavía no existe | El APK abre pero no puede ingresar | Para probar: un túnel HTTPS a tu PC (`cloudflared tunnel --url http://localhost:3000` o ngrok) y esa URL en el perfil `preview`. Para el cliente: la API publicada (docs/DESPLIEGUE.md) |
| 4 | Al cerrar sesión no se borra el token del teléfono (`src/auth.tsx` → `logout`) | Un teléfono compartido sigue recibiendo avisos del usuario anterior | Nuevo `DELETE /notifications/devices/:token`, llamado antes de `api.auth.logout()` |
| 5 | La API manda `data.screen` (`payments`, `charge`, `parcels`, `visits`, `reservations`, `maintenance`, `announcements`, `finance`), pero la app no abre nada al tocar la notificación | Tocar la notificación sólo abre la app en el inicio | Un mapa `screen → ruta`: `payments`→`/(resident)/payments`, `charge`→`/(resident)/charge`, `parcels`→`/(resident)/parcels`, `visits`→`/(resident)/visits`, `reservations`→`/(resident)/reservations`, `maintenance`→`/(resident)/maintenance`, `announcements`→`/(resident)`; `finance` es del panel web y se ignora en la app. Para el guardia: `visits`→`/(guard)/visits`, `parcels`→`/(guard)/parcels` |
| 6 | El push no lleva el condominio (`data` sin `condominiumId`) | Un usuario con dos condominios puede abrir la pantalla equivocada | La API agrega `condominiumId` en `data`; la app cambia de membresía (`selectMembership`) antes de navegar |
| 7 | Todas las notificaciones van al canal `default` | El usuario no puede silenciar una categoría desde Android | Canales `pagos`, `porteria`, `reservas`, `mantenimiento`, `carga` y `avisos`; la API envía `channelId` según `data.screen` |
| 8 | No hay ícono de notificación | Android muestra un cuadrado blanco en la barra de estado | `assets/notification-icon.png`: silueta blanca, 96×96, fondo transparente, en el plugin `expo-notifications` |
| 9 | Nadie le envía notificaciones al guardia | La app de portería no avisa nada | Queda listo el ruteo; los avisos al guardia (delivery, seguridad) entran con la fase 6 |
| 10 | El token se registra en cada inicio, pero no se escucha si cambia | Si FCM renueva el token, los avisos dejan de llegar | `Notifications.addPushTokenListener` para volver a registrarlo |

## 7. Prompt para Claude Code (Fase 5.1)

```
Leé CLAUDE.md y docs/MOVIL-APK-Y-PUSH.md (secciones 1 a 6). Rama feat/fase-5-1-push-apk a partir de la
fase 5 terminada. NO cambies pantallas, estilos ni reglas de negocio: sólo push, compilación y APK.
Resolvé los 10 hallazgos de la sección 6, en este orden:
1. app.config.ts: extra.eas.projectId fijo (te lo paso: <PROJECT_ID>), android.googleServicesFile
   = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json', ícono de notificación
   (assets/notification-icon.png, silueta blanca 96x96), version/versionCode. Instalá con npx expo install
   expo-build-properties y habilitá usesCleartextTraffic sólo si APP_VARIANT es development.
2. eas.json: development (developmentClient, apk, APP_VARIANT=development), preview (apk, distribución
   interna, EXPO_PUBLIC_API_URL=<URL HTTPS del túnel o del servidor>), production (aab, autoIncrement).
3. src/push.ts: canales por categoría; mapa screen → ruta de la sección 6 (residente y guardia);
   useLastNotificationResponse en app/_layout.tsx para abrir la pantalla al tocar, también con la app
   cerrada; cambiar de condominio si data.condominiumId es otro; addPushTokenListener; con la app abierta,
   mostrar el aviso con el toast del prototipo e invalidar las consultas de React Query.
4. src/auth.tsx: en logout, borrar el token del dispositivo (nuevo endpoint) antes de cerrar sesión.
5. API: DELETE /notifications/devices/:token (sólo el dueño); NotificationsService agrega
   condominiumId y channelId a cada push (channelId según data.screen); pruebas unitarias del mapa.
   Agregá el método al cliente de packages/shared.
6. scripts/push-test.mjs: manda un push de prueba a los dispositivos de un correo dado.
7. Actualizá docs/DESPLIEGUE.md (APK con EAS y con Android Studio, firma, túnel para pruebas).
Verificá con CLAUDE.md §5 y abrí el PR. No subas la clave de la cuenta de servicio ni keystores.
```

## 8. Checklist de prueba en el teléfono

- [ ] El APK se instala y entra con `residente@toborochi.bo`.
- [ ] Pide permiso de notificaciones y aparece un registro en `DeviceToken`.
- [ ] Al emitir expensas desde el panel web, llega «Nueva expensa emitida» y, al tocarla, se abre Pagos.
- [ ] Al registrar un paquete en portería, llega el aviso y se abre Paquetes.
- [ ] Con la app abierta se ve el toast, sin notificación duplicada.
- [ ] En los ajustes de Android aparecen los canales por categoría.
- [ ] Al cerrar sesión desaparece el registro de `DeviceToken` y no llegan más avisos.
- [ ] El ícono de la barra de estado se ve bien, no como un cuadrado blanco.
