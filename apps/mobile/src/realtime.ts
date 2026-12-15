import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { REALTIME_NAMESPACE, RealtimeEvent } from '@condominio360/shared';
import { API_URL, session } from './api';
import type { IconName } from './Icon';

/** Ícono del aviso según la pantalla a la que apunta (como `note(m, k)` del prototipo). */
const NOTE_ICON: Record<string, IconName> = { charge: 'bolt', payments: 'pay', parcels: 'box', reservations: 'cake', visits: 'visit', maintenance: 'serv' };

/** Estado en vivo (cargadores, sesiones, portería) mientras la app está en primer plano. */
export function useRealtime(enabled: boolean, note?: (msg: string, icon?: IconName) => void) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    let socket: ReturnType<typeof io> | null = null;
    let cancelled = false;
    (async () => {
      const token = await session.getAccessToken();
      if (cancelled || !token) return;
      const origin = API_URL.replace(/\/api\/v1\/?$/, '');
      socket = io(origin + REALTIME_NAMESPACE, { auth: { token }, transports: ['websocket'] });
      const refresh = (...keys: string[]) => () => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      socket.on(RealtimeEvent.CHARGER_STATUS, refresh('chargers'));
      socket.on(RealtimeEvent.SESSION_UPDATED, refresh('sessions', 'chargers', 'wallet'));
      socket.on(RealtimeEvent.NOTIFICATION_NEW, (n: { body?: string; data?: { screen?: string } }) => {
        refresh('notifications', 'statement', 'parcels', 'passes', 'wallet')();
        if (n?.body) note?.(n.body, NOTE_ICON[n.data?.screen ?? ''] ?? 'bell');
      });
      socket.on(RealtimeEvent.ACCESS_VALIDATED, refresh('access-logs', 'passes'));
      socket.on(RealtimeEvent.PARCEL_RECEIVED, refresh('parcels'));
      socket.on(RealtimeEvent.PAYMENT_UPDATED, refresh('statement'));
    })();
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [enabled, qc, note]);
}
