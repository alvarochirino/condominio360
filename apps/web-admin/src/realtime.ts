import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io } from 'socket.io-client';
import { REALTIME_NAMESPACE, RealtimeEvent } from '@condominio360/shared';
import { getAccessToken } from './api';

/** Conecta al tiempo real y refresca las consultas afectadas por cada evento. */
export function useRealtime(enabled: boolean) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!enabled) return;
    const origin = import.meta.env.VITE_REALTIME_URL || window.location.origin;
    const socket = io(origin + REALTIME_NAMESPACE, { auth: { token: getAccessToken() }, transports: ['websocket'] });
    const refresh = (...keys: string[]) => () => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    socket.on(RealtimeEvent.CHARGER_STATUS, refresh('chargers', 'dashboard'));
    socket.on(RealtimeEvent.SESSION_UPDATED, refresh('sessions', 'chargers', 'dashboard', 'energy'));
    socket.on(RealtimeEvent.ACCESS_VALIDATED, refresh('access-logs', 'passes'));
    socket.on(RealtimeEvent.PARCEL_RECEIVED, refresh('parcels', 'dashboard'));
    socket.on(RealtimeEvent.PAYMENT_UPDATED, refresh('payments', 'charges', 'units', 'dashboard'));
    socket.on(RealtimeEvent.NOTIFICATION_NEW, refresh('notifications'));
    return () => {
      socket.disconnect();
    };
  }, [enabled, qc]);
}
