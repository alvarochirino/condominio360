import Constants from 'expo-constants';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { createApiClient, type AuthTokens } from '@condominio360/shared';

const ACCESS = 'c360_access';
const REFRESH = 'c360_refresh';

export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? (Constants.expoConfig?.extra?.apiUrl as string) ?? 'http://localhost:3000/api/v1';

/** En web (Expo web) SecureStore no existe: se usa localStorage sólo para pruebas. */
const store = {
  get: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.getItem(k) ?? null) : SecureStore.getItemAsync(k)),
  set: (k: string, v: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.setItem(k, v)) : SecureStore.setItemAsync(k, v)),
  del: (k: string) => (Platform.OS === 'web' ? Promise.resolve(globalThis.localStorage?.removeItem(k)) : SecureStore.deleteItemAsync(k)),
};

let condominiumId: string | null = null;
let onUnauthorized: (() => void) | null = null;

export const session = {
  setCondominiumId: (id: string | null) => {
    condominiumId = id;
  },
  getCondominiumId: () => condominiumId,
  onUnauthorized: (fn: () => void) => {
    onUnauthorized = fn;
  },
  getAccessToken: () => store.get(ACCESS),
};

export const api = createApiClient({
  baseUrl: API_URL,
  getCondominiumId: () => condominiumId,
  tokens: {
    getAccessToken: () => store.get(ACCESS),
    getRefreshToken: () => store.get(REFRESH),
    setTokens: async (t: AuthTokens) => {
      await store.set(ACCESS, t.accessToken);
      await store.set(REFRESH, t.refreshToken);
    },
    clear: async () => {
      await store.del(ACCESS);
      await store.del(REFRESH);
    },
  },
  onUnauthorized: () => onUnauthorized?.(),
});
