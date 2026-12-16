import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { PUSH_CHANNELS } from '@condominio360/shared';
import { api } from './api';

/** Token Expo registrado en la API desde este teléfono (para darlo de baja al cerrar sesión). */
const TOKEN_KEY = 'c360_push_token';

// Con la app abierta el aviso se muestra con el toast del prototipo (ver src/notify.ts): sin banner del
// sistema, así no aparece dos veces.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: false,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const native = Platform.OS === 'ios' || Platform.OS === 'android';

export function getStoredPushToken(): Promise<string | null> {
  return native ? SecureStore.getItemAsync(TOKEN_KEY) : Promise.resolve(null);
}

/** Un canal por categoría: se pueden silenciar desde Ajustes → Apps → CONDOMINIO 360 → Notificaciones. */
async function ensureChannels() {
  if (Platform.OS !== 'android') return;
  for (const c of PUSH_CHANNELS) {
    await Notifications.setNotificationChannelAsync(c.id, {
      name: c.name,
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
    });
  }
}

let tokenSub: ReturnType<typeof Notifications.addPushTokenListener> | null = null;
let running: Promise<void> | null = null;

/** Pide permiso, obtiene el token Expo y lo registra en la API. Se llama al iniciar sesión. */
export function registerForPush(): Promise<void> {
  running ??= doRegister().finally(() => {
    running = null;
  });
  return running;
}

async function doRegister() {
  if (!native) return;
  if (!Device.isDevice) {
    console.info('[push] Emulador o simulador: no recibe notificaciones push.');
    return;
  }
  try {
    await ensureChannels();
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') {
      console.warn('[push] Permiso de notificaciones negado: este teléfono no va a recibir avisos.');
      return;
    }
    const projectId = (Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId) as string | undefined;
    if (!projectId) {
      console.warn('[push] Falta extra.eas.projectId en app.config.ts: no se puede obtener el token push.');
      return;
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    const previous = await getStoredPushToken();
    await api.notifications.registerDevice(token, Platform.OS === 'ios' ? 'ios' : 'android');
    await SecureStore.setItemAsync(TOKEN_KEY, token);
    if (previous && previous !== token) await api.notifications.unregisterDevice(previous).catch(() => undefined);
    // Si el sistema cambia el token del teléfono, se vuelve a registrar.
    tokenSub ??= Notifications.addPushTokenListener(() => void registerForPush());
  } catch (e) {
    console.warn('[push] No se pudo registrar el teléfono en la API:', (e as Error).message);
  }
}

/** Al cerrar sesión: la API borra el token y este teléfono deja de recibir avisos de esa cuenta. */
export async function unregisterPush() {
  tokenSub?.remove();
  tokenSub = null;
  const token = await getStoredPushToken().catch(() => null);
  if (!token) return;
  await api.notifications.unregisterDevice(token).catch((e) => console.warn('[push] No se pudo dar de baja el teléfono:', (e as Error).message));
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
}
