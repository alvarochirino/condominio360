# Paso a paso: APK con notificaciones push (Firebase)

Guía para hacerlo completo desde Visual Studio Code, en Windows. Cada etapa termina con un **control**: no pases a la siguiente hasta que el control dé bien.

Lo que vas a tener al final: un **APK instalable**, conectado a la **demo de Railway**, que recibe avisos del sistema y, al tocarlos, abre la pantalla correcta.

Cuánto lleva: entre 2 y 3 horas, más la espera de la compilación en la nube.

Datos que vas a ir anotando (completá a medida que avances):

| Dato | Valor |
|---|---|
| URL de la API demo | `https://......................` |
| projectId de Expo | `........-....-....-....-............` |
| Proyecto de Firebase | `condominio360` |
| Paquete Android | `bo.arqplan.condominio360` (no cambiarlo nunca) |

---

## Etapa 0 · Preparar la PC (10 min)

1. Abrí la carpeta del repositorio en VS Code y abrí una terminal (**Terminal → New Terminal**, PowerShell).
2. Revisá las versiones:
   ```powershell
   node -v      # tiene que ser 20.19 o mayor (ideal 22)
   git --version
   ```
3. Traé lo último de GitHub y dejá `main` al día:
   ```powershell
   git checkout main
   git pull
   git fetch origin
   git merge origin/docs/apk-firebase-v2     # trae esta guía y docs/MOVIL-APK-Y-PUSH.md v2
   git push
   ```
   La rama vieja `docs/movil-push-apk` **no** se fusiona: quedó reemplazada.
4. Instalá dependencias y la herramienta de Expo:
   ```powershell
   npm install
   npm i -g eas-cli
   ```

**✔ Control 0:** `npm run typecheck -w @condominio360/mobile` termina sin errores.

---

## Etapa 1 · Railway: la API tiene que poder enviar avisos (10 min)

1. Entrá a railway.com → tu proyecto → **verificá la cuenta** si te lo pide. Sin verificar, la salida a internet está limitada y la API no puede llamar al servicio de avisos de Expo.
2. En el servicio **api** del entorno **demo**, copiá el dominio público (Settings → Networking). Anotalo en la tabla de arriba.
3. Abrí en el navegador, **también desde el celular**:
   `https://<URL de la API demo>/api/v1/health`

**✔ Control 1:** en las dos pantallas ves `{"status":"ok", ...}`. Si el celular no la abre, el APK tampoco va a poder.

---

## Etapa 2 · Expo: crear el proyecto EAS (10 min)

1. Creá una cuenta gratuita en https://expo.dev, si no la tenés.
2. En la terminal:
   ```powershell
   cd apps/mobile
   eas login
   eas init
   ```
3. Elegí **crear un proyecto nuevo** llamado `condominio360`. Como la app usa `app.config.ts`, EAS no puede escribir el id solo y te muestra un mensaje con el **projectId** (un UUID). Copialo a la tabla de arriba.
4. Volvé a la raíz: `cd ../..`

**✔ Control 2:** en expo.dev → Projects aparece **condominio360**.

---

## Etapa 3 · Firebase (20 min)

1. Entrá a https://console.firebase.google.com → **Agregar proyecto** → nombre `condominio360` → podés desactivar Google Analytics → **Crear**.
2. En el inicio del proyecto, tocá el ícono de **Android** («Agregar app»):
   - Nombre del paquete: **`bo.arqplan.condominio360`**, exactamente así.
   - Apodo: `CONDOMINIO 360`. El certificado SHA-1 no hace falta.
   - **Registrar app** → **Descargar google-services.json**.
   - Los pasos siguientes del asistente (agregar el SDK) **saltealos**: eso lo resuelve Expo.
3. Copiá el archivo descargado a **`apps/mobile/google-services.json`**. Debe quedar al lado de `app.config.ts`, con ese nombre exacto.
4. Generá la clave para enviar avisos: **⚙ Configuración del proyecto → Cuentas de servicio → Generar nueva clave privada**. Se descarga un `.json` **secreto**. Guardalo **fuera del repositorio**, por ejemplo en `Documentos\claves\condominio360-fcm.json`. Nunca lo subas a GitHub.
5. Subí esa clave a Expo:
   ```powershell
   cd apps/mobile
   eas credentials -p android
   ```
   Elegí, en orden: perfil **preview** → **Google Service Account** → **Manage your Google Service Account Key for Push Notifications (FCM V1)** → **Set up a Google Service Account Key for Push Notifications (FCM V1)** → **Upload a new service account key** → la ruta del `.json` secreto. Después: `cd ../..`

**✔ Control 3:**
- Existe `apps/mobile/google-services.json`, y adentro dice `"package_name": "bo.arqplan.condominio360"`.
- En expo.dev → condominio360 → **Credentials → Android** aparece la clave FCM V1.

---

## Etapa 4 · Arreglos con Claude Code (60–90 min)

Hacelo en **cuatro prompts chicos**, uno por vez, todos en la misma rama. Después de cada uno corré el control antes de pasar al siguiente.

Primero creá la rama:
```powershell
git checkout -b feat/apk-push-firebase
```

### Prompt 4.1 · Configuración de la app y del build
Reemplazá `<PROJECT_ID>` y `<URL_API_DEMO>` por tus datos (la URL sin `/api/v1` al final).

```
Leé CLAUDE.md y docs/MOVIL-APK-Y-PUSH.md. Estamos en la rama feat/apk-push-firebase.
NO cambies pantallas, estilos ni reglas de negocio. Sólo configuración:
1. apps/mobile/app.config.ts:
   - extra.eas = { projectId: '<PROJECT_ID>' } fijo (ya no depende de EAS_PROJECT_ID ni de .env).
   - extra.apiUrl = process.env.EXPO_PUBLIC_API_URL ?? '<URL_API_DEMO>/api/v1'.
   - android.googleServicesFile = './google-services.json'; android.versionCode = 1.
   - Plugin expo-notifications: { icon: './assets/notification-icon.png', color: '#18764a' }.
2. Creá apps/mobile/assets/notification-icon.png: 96x96, sólo blanco sobre fondo transparente, con la
   silueta del ícono de la app (sin colores ni degradados). Hacelo con un script en scripts/ que lo genere
   a partir de assets/icon.png, o dibujando la silueta en SVG y convirtiéndola.
3. apps/mobile/eas.json, perfiles:
   - development: developmentClient true, distribution internal, android.buildType apk,
     env EXPO_PUBLIC_API_URL = '<URL_API_DEMO>/api/v1'.
   - preview: distribution internal, android.buildType apk, env EXPO_PUBLIC_API_URL = '<URL_API_DEMO>/api/v1'.
   - production: android.buildType app-bundle, autoIncrement true, env con la URL de producción
     (dejá un comentario en docs para reemplazarla cuando exista).
   No agregues usesCleartextTraffic: la API es HTTPS.
4. Confirmá que google-services.json NO está ignorado por .gitignore y que ningún *-fcm*.json,
   *firebase-adminsdk*.json, *.keystore ni *.jks se pueda subir (agregalos a .gitignore).
5. Actualizá apps/mobile/.env.example quitando EAS_PROJECT_ID.
Corré: npm run typecheck -w @condominio360/mobile y, en apps/mobile, npx expo config --type public.
Mostrame en la salida de expo config los valores de extra.eas.projectId, extra.apiUrl,
android.googleServicesFile y los plugins. Hacé commit "apk: configuración de build y push".
```

**✔ Control 4.1:** en la salida de `npx expo config --type public` ves tu projectId, tu URL y `./google-services.json`.

### Prompt 4.2 · La app: canales, abrir la pantalla al tocar y cerrar sesión

```
Seguimos en feat/apk-push-firebase. NO cambies pantallas ni estilos. Trabajá en apps/mobile:
1. src/push.ts:
   - Canales Android (setNotificationChannelAsync): pagos "Pagos y expensas", porteria "Portería y visitas",
     reservas "Reservas", mantenimiento "Mantenimiento y servicios", carga "Carga de vehículos",
     comunidad "Comunidad", default "Avisos del condominio". Todos con importancia HIGH.
   - Exportá screenToRoute(screen, perfil) con este mapa:
     Residente: payments→/(resident)/payments, charge→/(resident)/charge, parcels→/(resident)/parcels,
     visits→/(resident)/visits, reservations→/(resident)/reservations, maintenance→/(resident)/maintenance,
     services→/(resident)/services, agenda→/(resident)/agenda, changos→/(resident)/changos,
     security→/(resident)/notifications, announcements→/(resident).
     Guardia: visits→/(guard)/visits, security→/(guard)/visits, parcels→/(guard)/parcels.
     Cualquier otro (por ejemplo finance) → null (no navegar).
   - Guardá el token registrado en SecureStore (clave c360_push_token) y exportá getStoredPushToken().
   - Notifications.addPushTokenListener: si el token cambia, volver a registrarlo en la API.
   - Logs claros: si falta projectId, si el permiso fue negado, si falló el registro.
2. app/_layout.tsx (dentro del árbol con sesión):
   - Al tocar una notificación, también con la app cerrada (useLastNotificationResponse):
     si data.condominiumId es de otra membresía, selectMembership(data.condominiumId); después
     router.push(screenToRoute(data.screen, perfil)). Evitá navegar dos veces por la misma respuesta.
   - Con la app abierta (addNotificationReceivedListener): mostrar el toast del prototipo con título y texto,
     e invalidar las consultas de React Query relacionadas. Cambiá setNotificationHandler para que con la
     app abierta no se muestre además el banner del sistema (sin duplicados).
3. src/auth.tsx, logout: antes de api.auth.logout(), si hay token guardado llamá
   api.notifications.unregisterDevice(token) (lo agrega el prompt 4.3; por ahora dejá el método tipado en
   packages/shared/src/api-client.ts como DELETE /notifications/devices/:token) y borrá el token guardado.
4. Pruebas unitarias simples de screenToRoute (si la app no tiene runner de pruebas, ponelas en
   packages/shared y exportá el mapa desde ahí).
Corré el typecheck de la app y de shared. Commit "apk: abrir pantallas desde notificaciones y canales".
```

**✔ Control 4.2:** el typecheck de la app termina sin errores.

### Prompt 4.3 · La API: datos del aviso, canal y baja del teléfono

```
Seguimos en feat/apk-push-firebase. Trabajá en apps/api y packages/shared:
1. NotificationsController: DELETE /notifications/devices/:token → borra el token sólo si pertenece al
   usuario autenticado (si no, 204 igual, sin revelar nada). Agregá unregisterDevice al cliente compartido
   si el prompt anterior no lo dejó.
2. NotificationsService.push: cada mensaje lleva
   data = { ...n.data, condominiumId: n.condominiumId }, channelId según data.screen
   (payments/finance→pagos; visits/parcels/security→porteria; reservations→reservas;
   maintenance/services→mantenimiento; charge→carga; agenda/changos/announcements→comunidad;
   otro→default) y priority 'high'. Registrá en el log cada ticket con error (sin datos personales).
   Mantené el borrado de tokens con DeviceNotRegistered y el filtro por NotificationPreference.
3. POST /notifications/test: envía "Prueba de avisos · CONDOMINIO 360" al usuario autenticado
   (a sus propios dispositivos). Sólo para pruebas: protegido por JWT, sin parámetros de destino.
4. Pruebas unitarias del mapa screen→channelId y del DELETE.
Corré: npm run build -w @condominio360/api && npm test -w @condominio360/api.
Commit "apk: canal y condominio en los avisos; baja de dispositivo; aviso de prueba".
```

**✔ Control 4.3:** las pruebas de la API pasan.

### Prompt 4.4 · Script de prueba, documentación y PR

```
Seguimos en feat/apk-push-firebase.
1. scripts/push-test.mjs: con API_URL, EMAIL y PASSWORD (variables de entorno) hace login y llama a
   POST /notifications/test; muestra cuántos dispositivos tiene el usuario (GET /auth/me o lo que exista).
2. docs/DESPLIEGUE.md: sección "App móvil: APK de prueba" que resuma docs/PASO-A-PASO-APK-FIREBASE.md
   (etapas 2, 3, 5 y 6) y la tabla de problemas frecuentes.
3. Verificación completa de CLAUDE.md §5 (build de shared, api con pruebas, web, typecheck de la app).
4. Abrí el PR hacia main con un resumen de los cambios y la lista de controles.
```

**✔ Control 4.4:** el PR está abierto y la integración de GitHub (**Actions**) queda en verde.

### Fusionar y desplegar la API
1. En GitHub, **Merge** del PR en `main`.
2. En Railway, el servicio **api** de la demo se redespliega solo si está conectado a `main`; si no, usá **Deploy**. Esperá a que diga *Active*.
3. Subí a GitHub `google-services.json`, si el prompt 4.1 no lo incluyó en el commit:
   ```powershell
   git checkout main
   git pull
   git status      # google-services.json debe aparecer versionado, la clave secreta NO
   ```

**✔ Control 4.5:** `https://<URL de la API demo>/api/v1/health` responde, y la documentación `/docs` muestra `DELETE /notifications/devices/{token}` y `POST /notifications/test`.

---

## Etapa 5 · Compilar el APK (20 min + cola)

```powershell
cd apps/mobile
eas build -p android --profile preview
```
- *«Generate a new Android Keystore?»* → **Y** (sí). Esa llave firma todas las versiones futuras: EAS la guarda.
- Si pregunta por subir archivos no versionados o por la configuración del monorepo, aceptá los valores por defecto.
- La compilación corre en la nube. Podés seguirla en expo.dev → Builds. En el plan gratuito puede esperar en cola.
- Al terminar te da un **enlace y un QR** del `.apk`.

**✔ Control 5:** la compilación aparece como **Finished** en expo.dev.

Si falla, abrí el log en expo.dev, buscá la primera línea con `error` y pegásela a Claude Code junto con `docs/PASO-A-PASO-APK-FIREBASE.md`.

---

## Etapa 6 · Instalar y probar (20 min)

1. En el celular, abrí el enlace o escaneá el QR → descargá el `.apk`.
2. Permití *«Instalar apps de origen desconocido»* para el navegador. Si Play Protect avisa, elegí **Instalar de todas formas**.
3. Abrí **CONDOMINIO 360** → ingresá con `residente@toborochi.bo` / `Demo2026!` → **Permitir** notificaciones.
4. Comprobá el registro del teléfono: Railway → servicio **Postgres** (demo) → **Data** → tabla `DeviceToken` → hay una fila nueva.
5. Aviso de prueba desde la PC:
   ```powershell
   $env:API_URL="https://<URL de la API demo>/api/v1"; $env:EMAIL="residente@toborochi.bo"; $env:PASSWORD="Demo2026!"
   node scripts/push-test.mjs
   ```
6. Seguí el guion de la sección 6 de `docs/MOVIL-APK-Y-PUSH.md`: expensa, pago, paquete, visita, seguridad, app abierta y cierre de sesión.

**✔ Control 6 (listo para demostrar):**
- [ ] Llega el aviso de prueba.
- [ ] La expensa emitida desde el panel llega y, al tocarla, abre **Pagos**.
- [ ] El paquete registrado por el guardia llega y abre **Paquetes**.
- [ ] El reporte a seguridad le llega al **guardia** (otro teléfono, o el mismo cambiando de usuario).
- [ ] Con la app abierta aparece el toast, sin aviso duplicado.
- [ ] En Ajustes de Android → Apps → CONDOMINIO 360 → Notificaciones aparecen los canales por categoría.
- [ ] Después de cerrar sesión no llegan avisos a ese teléfono.
- [ ] El ícono de la barra de estado se ve bien, no como un cuadrado blanco.

---

## Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| No aparece la fila en `DeviceToken` | Falta el projectId, el permiso fue negado o la app no llega a la API | Control 4.1; Ajustes → Apps → CONDOMINIO 360 → Notificaciones; Control 1 desde el celular |
| Hay fila, pero no llega nada | Falta la clave FCM V1 en Expo, o la API no tiene salida a internet | Control 3; cuenta de Railway verificada; logs del servicio api («Fallo de envío push» o tickets con error) |
| Error `InvalidCredentials` en los logs | La clave FCM es de otro proyecto de Firebase | Volver a generar la clave en el **mismo** proyecto del `google-services.json` y subirla con `eas credentials` |
| Error `MismatchSenderId` | `google-services.json` de otro proyecto | Descargarlo de nuevo del proyecto `condominio360`, compilar de nuevo |
| La compilación falla: `google-services.json` not found | El archivo no está en el repositorio | Commit del archivo en `apps/mobile/` y volver a compilar |
| La app no ingresa | URL de API equivocada dentro del APK | Revisar `EXPO_PUBLIC_API_URL` del perfil `preview`; abrir `/api/v1/health` en el celular; recompilar |
| Al tocar el aviso no abre la pantalla | `data.screen` sin ruta o API sin redesplegar | Comprobar que Railway desplegó el último `main` (Control 4.5) |
| Cuadrado blanco en la barra | Ícono de notificación a color | Revisar `assets/notification-icon.png` (blanco sobre transparente) |
| Probaste con Expo Go y no llega nada | Expo Go no recibe push remotos en Android | Usar siempre el APK |

## Antes de entregar el APK a otras personas
- La llave de firma (keystore) queda en EAS. No la borres: sin ella, los teléfonos no aceptan actualizaciones del mismo APK.
- Para cada nueva versión, subí `version` en `app.config.ts`. Con `appVersionSource: remote`, EAS incrementa el `versionCode` en `production`; en `preview` subilo a mano si hace falta.
- El APK apunta a la **demo**. Cuando exista producción, se compila con `--profile production`, que genera un AAB para Play Store, o con un perfil APK que apunte a la API de producción.
