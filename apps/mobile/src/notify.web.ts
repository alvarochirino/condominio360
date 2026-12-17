import type { IconName } from './Icon';

/**
 * En la versión web de la app (la que usa scripts/compare-screens.mjs) no hay avisos push:
 * `expo-notifications` no implementa `getLastNotificationResponse` en web y rompía el arranque.
 * Los avisos en vivo siguen llegando por Socket.IO (realtime.ts).
 */
export function usePushNotifications(_note: (msg: string, icon?: IconName) => void) {}
