import { Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/api';
import { PassSheet, SpacePic } from '../../src/areas';
import { byPrototypeOrder } from '../../src/community';
import { useAuth } from '../../src/auth';
import { bs, dateLaPaz, laPaz, longDate, timeLaPaz } from '../../src/format';
import { Big, Ico, Item, Mute, Page, Pill, Sec } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { heading, tint, useTheme } from '../../src/theme';

/** Reservá (prototipo `P.reservas`). */
export default function Reservations() {
  const t = useTheme();
  const router = useRouter();
  const { membership } = useAuth();
  const { sheet } = useSheet();
  const areas = useQuery({ queryKey: ['areas'], queryFn: api.reservations.areas });
  const mine = useQuery({ queryKey: ['reservations', 'mine'], queryFn: () => api.reservations.list({ mine: true }) });
  const today = laPaz().date;
  const myRes = (mine.data ?? []).filter((r) => (r.status === 'APPROVED' || r.status === 'PENDING') && dateLaPaz(r.endsAt) >= today);

  return (
    <Page>
      <Big title="Reservá" sub="Pa’l cumple, la churrasqueada o la reunión familiar" />
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {byPrototypeOrder(areas.data ?? []).map((a) => (
          <Pressable
            key={a.id}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/(resident)/reservar', params: { id: a.id } })}
            style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: t.card, borderWidth: 1, borderColor: t.line }}
          >
            <SpacePic area={a} height={170} />
            <View style={{ paddingHorizontal: 14, paddingTop: 10, paddingBottom: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <Text style={[heading(15, 700), { color: t.ink, flex: 1 }]}>{a.name}</Text>
                <Pill label={a.priceCents ? bs(a.priceCents) : 'Sin costo'} bg={t.soft} color={t.ink} />
              </View>
              <Mute>{`${a.description ? a.description + ' ' : ''}${a.capacity ? `Hasta ${a.capacity} personas.` : ''}`.trim()}</Mute>
            </View>
          </Pressable>
        ))}
      </View>
      {myRes.length > 0 && (
        <>
          <Sec title="Mis reservas" />
          <View style={{ gap: 10, marginHorizontal: 16 }}>
            {myRes.map((r) => (
              <Item
                key={r.id}
                lead={<Ico icon="cake" color={t.pink} />}
                title={r.commonAreaName ?? 'Reserva'}
                sub={`${longDate(dateLaPaz(r.startsAt))} · ${timeLaPaz(r.startsAt)}–${timeLaPaz(r.endsAt)}`}
                end={r.status === 'APPROVED' ? <Pill label="Confirmada" bg={tint(t.green, 15)} color={t.green} /> : <Pill label="Por aprobar" bg={tint(t.sun, 20)} color={t.waitInk} />}
                onPress={() => sheet(<PassSheet r={r} condo={membership?.condominiumName ?? ''} />)}
              />
            ))}
          </View>
        </>
      )}
      <View style={{ height: 24 }} />
    </Page>
  );
}
