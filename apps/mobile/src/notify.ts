import { useEffect, useRef, useState } from 'react';
import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { pushRoute } from '@condominio360/shared';
import { useAuth } from './auth';
import { noteIcon, NOTE_QUERIES } from './realtime';
import type { IconName } from './Icon';

type Pending = { screen?: string; condominiumId?: string };
const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/**
 * Avisos push con la sesión iniciada:
 *  - Al tocar un aviso (también con la app cerrada) abre su pantalla; si es de otro condominio del usuario,
 *    primero cambia de condominio.
 *  - Con la app abierta muestra el toast del prototipo y refresca los datos.
 */
export function usePushNotifications(note: (msg: string, icon?: IconName) => void) {
  const router = useRouter();
  const qc = useQueryClient();
  const { ready, me, membership, profile, selectMembership } = useAuth();
  const last = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);

  useEffect(() => {
    if (!last || last.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = last.notification.request.identifier;
    if (handled.current === id) return; // la misma respuesta no navega dos veces
    handled.current = id;
    const d = last.notification.request.content.data ?? {};
    setPending({ screen: str(d.screen), condominiumId: str(d.condominiumId) });
    void Notifications.clearLastNotificationResponseAsync();
  }, [last]);

  useEffect(() => {
    if (!pending || !ready || !me) return;
    const c = pending.condominiumId;
    if (c && membership?.condominiumId !== c && me.memberships.some((m) => m.condominiumId === c)) {
      selectMembership(c); // al cambiar la membresía este efecto vuelve a correr y navega
      return;
    }
    setPending(null);
    const route = pushRoute(pending.screen, profile);
    if (route) setTimeout(() => router.push(route as never), 0);
  }, [pending, ready, me, membership, profile, selectMembership, router]);

  useEffect(() => {
    if (!me) return;
    const sub = Notifications.addNotificationReceivedListener((n) => {
      const { body, data } = n.request.content;
      NOTE_QUERIES.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      if (body) note(body, noteIcon(data?.screen));
    });
    return () => sub.remove();
  }, [me, qc, note]);
}
