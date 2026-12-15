import { useEffect } from 'react';
import { Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppNotification } from '@condominio360/shared';
import { api } from '../../src/api';
import { dateLaPaz, laPaz, timeLaPaz } from '../../src/format';
import type { IconName } from '../../src/Icon';
import { Hdr, Ico, Mute, Page } from '../../src/kit';
import { body, useTheme } from '../../src/theme';

/** Ícono de la notificación según su pantalla de destino (`n.k` del prototipo). */
function iconOf(n: AppNotification): IconName {
  const s = (n.data as { screen?: string } | null)?.screen ?? '';
  if (s.includes('charge') || s.includes('ev') || /carga|cargador/i.test(n.title)) return 'bolt';
  if (s.includes('parcel') || /paquete/i.test(n.title)) return 'box';
  if (s.includes('pay') || s.includes('finance') || /expensa|pago/i.test(n.title)) return 'pay';
  if (s.includes('agenda')) return 'agenda';
  if (s.includes('services')) return 'serv';
  if (s.includes('security') || s.includes('visits')) return 'alert';
  if (s.includes('reserv')) return 'cake';
  return 'bell';
}

/** Notificaciones (prototipo `P.notas`): al abrir quedan todas leídas. */
export default function Notifications() {
  const t = useTheme();
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  useEffect(() => {
    void api.notifications.readAll().then(() => qc.invalidateQueries({ queryKey: ['notifications'] }));
  }, [qc]);
  const today = laPaz().date;
  const yest = dateLaPaz(new Date(Date.now() - 86_400_000).toISOString());
  const when = (iso: string) => {
    const d = dateLaPaz(iso);
    return d === today ? timeLaPaz(iso) : d === yest ? 'ayer' : `${d.slice(8)}/${d.slice(5, 7)}`;
  };
  return (
    <Page>
      <Hdr title="Notificaciones" />
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {(list.data ?? []).map((n) => (
          <View key={n.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 12, paddingHorizontal: 14 }}>
            <Ico icon={iconOf(n)} color={t.ink} />
            <View style={{ flex: 1 }}>
              <Text style={[body(15, 500), { color: t.ink }]}>{n.body ? `${n.title}. ${n.body}` : n.title}</Text>
              <Text style={[body(13), { color: t.mute }]}>{when(n.createdAt)}</Text>
            </View>
          </View>
        ))}
        {list.data && list.data.length === 0 && <Mute center>Al día.</Mute>}
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
