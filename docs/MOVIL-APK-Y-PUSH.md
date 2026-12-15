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

## 6. Prompt para Claude Code (Fase 5.1)

```
Leé CLAUDE.md y docs/MOVIL-APK-Y-PUSH.md. Rama feat/fase-5-1-push-apk, a partir de la fase 5 terminada.
1. app.config.ts: android.googleServicesFile = process.env.GOOGLE_SERVICES_JSON ?? './google-services.json';
   leer EAS_PROJECT_ID; versionCode/versionName; agregar expo-build-properties
   (npx expo install expo-build-properties) con android.usesCleartextTraffic sólo cuando
   APP_VARIANT sea development o preview. Agregá google-services.json y las claves *.json de
   cuentas de servicio y *.keystore/*.jks a .gitignore, salvo el google-services.json si decido versionarlo.
2. eas.json: perfiles development (developmentClient, APK), preview (APK, distribución interna) y production
   (AAB para Play Store), cada uno con EXPO_PUBLIC_API_URL y APP_VARIANT.
3. src/push.ts: canales de Android por categoría (pagos, portería, reservas, mantenimiento, avisos) con los
   textos del prototipo; manejar la notificación con la app abierta (toast igual al prototipo); al tocarla
   navegar según data.screen (useLastNotificationResponse + router.push); volver a registrar el token si
   cambia (addPushTokenListener); borrar el token al cerrar sesión (nuevo DELETE /notifications/devices/:token).
4. API NotificationsService: enviar channelId según la categoría, respetar NotificationPreference si ya existe,
   guardar los recibos de Expo y limpiar tokens con DeviceNotRegistered (verificar). Pruebas unitarias.
5. scripts/push-test.mjs: envía una notificación de prueba a los dispositivos de un usuario (para soporte).
6. Actualizá docs/DESPLIEGUE.md (APK con EAS y local con Android Studio, firma, keystore) y el README.
Verificá con CLAUDE.md §5 (typecheck de la app incluido) y abrí el PR. No subas llaves ni secretos.
```

Después de este PR, compilá con `eas build -p android --profile preview` y probá el punto 5 en un teléfono real.
