import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../src/api';
import { PassSheet, SpacePic } from '../../src/areas';
import { useAuth } from '../../src/auth';
import { Pick } from '../../src/community';
import { bs, cap1, laPaz, longDate, MON } from '../../src/format';
import { Icon } from '../../src/Icon';
import { H3, Hdr, Mute, Opt, Page, Sum } from '../../src/kit';
import { useSheet, type PayMethod } from '../../src/pay';
import { body, heading, tint, useTheme } from '../../src/theme';
import { Button, ErrorText, Field, useToast } from '../../src/ui';

const MOTIVOS = ['Cumpleaños', 'Churrasqueada', 'Reunión familiar', 'Otro'] as const;
type Motivo = (typeof MOTIVOS)[number];
const PAYS: [string, string][] = [
  ['expensa', 'A mi cuenta de expensas'],
  ['qr', 'QR interoperable ahora'],
  ['card', 'Tarjeta ahora'],
];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

/** Reservar un área (prototipo `P.reservar`, `rday`, `rslot`, `rpay`, `rconf`). */
export default function Reservar() {
  const t = useTheme();
  const router = useRouter();
  const qc = useQueryClient();
  const toast = useToast();
  const { sheet, paySheet } = useSheet();
  const { membership } = useAuth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const areas = useQuery({ queryKey: ['areas'], queryFn: api.reservations.areas });
  const a = areas.data?.find((x) => x.id === id);

  const today = laPaz().date;
  const [y0, m0] = [Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1];
  const [ym, setYm] = useState(y0 * 12 + m0);
  const y = Math.floor(ym / 12);
  const m = ym % 12;
  const month = `${y}-${String(m + 1).padStart(2, '0')}`;
  const booked = useQuery({ queryKey: ['booked', id, month], queryFn: () => api.reservations.booked(id!, month), enabled: !!id });

  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<string | null>(null);
  const [motivo, setMotivo] = useState<Motivo>('Cumpleaños');
  const [inv, setInv] = useState('');
  const [hon, setHon] = useState('');
  const [pay, setPay] = useState('expensa');
  const [ok, setOk] = useState(false);

  const count = useMemo(() => {
    const c = new Map<string, number>();
    for (const b of booked.data ?? []) c.set(`${b.date}|${b.slot}`, (c.get(`${b.date}|${b.slot}`) ?? 0) + 1);
    return c;
  }, [booked.data]);

  const create = useMutation({
    mutationFn: () => {
      const [s, e] = slot!.split('–');
      const startsAt = new Date(`${date}T${s}:00-04:00`);
      let endsAt = new Date(`${date}T${e}:00-04:00`);
      if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86_400_000);
      return api.reservations.create({ commonAreaId: a!.id, startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString(), motive: motivo, guests: Math.round(Number(inv)), honoree: hon.trim() || undefined });
    },
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['reservations'] });
      void qc.invalidateQueries({ queryKey: ['booked'] });
      void qc.invalidateQueries({ queryKey: ['statement'] });
      const done = () => {
        toast(`Reserva confirmada: ${a!.name}, ${date!.slice(8)}/${date!.slice(5, 7)} ${slot}.`, 'cake');
        router.navigate('/(resident)/reservations');
        setTimeout(() => sheet(<PassSheet r={r} condo={membership?.condominiumName ?? ''} />), 300);
      };
      if (pay === 'expensa' || !a!.priceCents || r.status !== 'APPROVED') done();
      else paySheet(a!.priceCents, `Reserva ${a!.name}`, done, pay as PayMethod);
    },
  });

  if (!a) return <Page><Hdr title="Reservar" /></Page>;

  const cap = a.capacity ?? 500;
  const per = Math.max(1, a.maxPerSlot);
  const first = new Date(Date.UTC(y, m, 1)).getUTCDay();
  const dim = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const off = (first + 6) % 7;
  const canPrev = ym > y0 * 12 + m0;
  const canNext = ym < y0 * 12 + m0 + 2;
  const nowMin = laPaz().minutes;
  const slotTaken = (d: string, s: string) => (count.get(`${d}|${s}`) ?? 0) >= per || (d === today && Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5)) <= nowMin);

  const confirm = () => {
    if (!ok) return toast('Aceptá el reglamento del área, porfa.', 'alert');
    const n = Math.round(Number(inv));
    if (!(n >= 1 && n <= cap)) return toast(`Poné entre 1 y ${cap} invitados.`, 'alert');
    create.mutate();
  };

  const cells: React.ReactNode[] = [];
  for (let i = 0; i < off; i++) cells.push(<View key={'o' + i} style={{ width: `${100 / 7}%`, aspectRatio: 1 }} />);
  for (let d = 1; d <= dim; d++) {
    const ds = iso(y, m, d);
    const n = a.slots.filter((s) => slotTaken(ds, s)).length;
    const past = ds < today;
    const full = !past && n === a.slots.length;
    const par = !past && n > 0 && !full;
    const sel = date === ds;
    const dot = past ? null : sel ? '#fff' : full ? t.red : par ? t.sun : t.green;
    cells.push(
      <View key={ds} style={{ width: `${100 / 7}%`, aspectRatio: 1, padding: 2 }}>
        <Pressable
          disabled={past || full}
          accessibilityRole="button"
          accessibilityLabel={longDate(ds)}
          onPress={() => {
            setDate(ds);
            setSlot(null);
          }}
          style={{ flex: 1, borderRadius: 13, backgroundColor: sel ? t.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={[body(15, 600), { color: sel ? '#fff' : past ? t.line : full ? t.mute : t.ink, textDecorationLine: full ? 'line-through' : 'none', fontVariant: ['tabular-nums'] }]}>{d}</Text>
          {dot && <View style={{ position: 'absolute', bottom: 5, width: 5, height: 5, borderRadius: 3, backgroundColor: dot }} />}
        </Pressable>
      </View>,
    );
  }

  return (
    <Page>
      <Hdr title={a.name} />
      <View style={{ marginHorizontal: 16 }}>
        <View style={{ borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: t.line }}>
          <SpacePic area={a} height={180} />
        </View>
        {a.photos.length > 1 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginTop: 10 }}>
            {a.photos.slice(1).map((p, i) => (
              <Image key={p} source={{ uri: p }} style={{ width: 110, height: 110, borderRadius: 12 }} accessibilityLabel={`Foto ${i + 2} de ${a.name}`} />
            ))}
          </ScrollView>
        )}

        <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 12, marginTop: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <Pressable accessibilityLabel="Mes anterior" disabled={!canPrev} onPress={() => setYm(ym - 1)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center', opacity: canPrev ? 1 : 0.4 }}>
              <Icon name="back" size={20} color={t.ink} />
            </Pressable>
            <Text style={[heading(16, 700), { color: t.ink }]}>{`${cap1(MON[m])} ${y}`}</Text>
            <Pressable accessibilityLabel="Mes siguiente" disabled={!canNext} onPress={() => setYm(ym + 1)} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center', opacity: canNext ? 1 : 0.4, transform: [{ scaleX: -1 }] }}>
              <Icon name="back" size={20} color={t.ink} />
            </Pressable>
          </View>
          <View style={{ flexDirection: 'row' }}>
            {['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((x, i) => (
              <Text key={i} style={[body(12), { color: t.mute, width: `${100 / 7}%`, textAlign: 'center', paddingVertical: 4 }]}>{x}</Text>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{cells}</View>
          <View style={{ flexDirection: 'row', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
            {[
              [t.green, 'Libre'],
              [t.sun, 'Un turno libre'],
              [t.red, 'Lleno'],
            ].map(([c, l]) => (
              <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: c }} />
                <Text style={[body(12), { color: t.mute }]}>{l}</Text>
              </View>
            ))}
          </View>
        </View>

        {date ? (
          <>
            <H3 style={{ marginTop: 16, marginBottom: 8 }}>{cap1(longDate(date))}</H3>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {a.slots.map((s) => {
                const bk = slotTaken(date, s);
                const on = slot === s;
                return (
                  <Pressable
                    key={s}
                    disabled={bk}
                    onPress={() => setSlot(s)}
                    style={{ width: '48.5%', minHeight: 46, borderWidth: 1.5, borderColor: on ? t.green : t.line, borderRadius: 14, padding: 8, backgroundColor: on ? tint(t.green, 10) : t.card, opacity: bk ? 0.4 : 1, alignItems: 'center', justifyContent: 'center' }}
                  >
                    <Text style={[body(14, 700), { color: on ? t.green : t.ink, textDecorationLine: bk ? 'line-through' : 'none', fontVariant: ['tabular-nums'] }]}>{s}</Text>
                    {bk && <Text style={[body(13), { color: t.mute }]}>Ocupado</Text>}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ gap: 12, marginTop: 14 }}>
              <Pick label="Motivo" value={motivo} options={MOTIVOS} onChange={setMotivo} />
              <Field label={`Invitados (máximo ${cap})`} value={inv} onChangeText={(v) => setInv(v.replace(/\D/g, ''))} keyboardType="number-pad" inputMode="numeric" />
              <Field label={motivo === 'Cumpleaños' ? '¿De quién es el cumple?' : 'Nombre del evento'} value={hon} onChangeText={setHon} placeholder={motivo === 'Cumpleaños' ? 'Ej. Sofía, 8 años' : 'Ej. Almuerzo familiar'} />
              <Text style={[body(13, 600), { color: t.mute }]}>¿Cómo pagás la reserva?</Text>
              {PAYS.map(([k, l]) => (
                <Opt key={k} on={pay === k} title={l} onPress={() => setPay(k)} />
              ))}
              <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: ok }} onPress={() => setOk(!ok)} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
                <View style={{ width: 22, height: 22, borderRadius: 6, borderWidth: 2, borderColor: ok ? t.green : t.line, backgroundColor: ok ? t.green : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {ok && <Icon name="check" size={14} color="#fff" strokeWidth={3} />}
                </View>
                <Text style={[body(14), { color: t.ink, flex: 1 }]}>Acepto el reglamento del área y la devolución de la garantía tras la inspección</Text>
              </Pressable>
              {!!a.rules && <Mute>{a.rules}</Mute>}
            </View>
            <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 16, marginTop: 14 }}>
              <Sum
                rows={[
                  { dt: 'Tarifa de uso', dd: a.priceCents ? bs(a.priceCents) : 'Sin costo' },
                  { dt: 'Garantía (se devuelve)', dd: a.depositCents ? bs(a.depositCents) : '–' },
                  { dt: 'Cancelás con menos de 24 h', dd: '50 % de la tarifa' },
                  { dt: 'Total', dd: bs(a.priceCents), tot: true },
                ]}
              />
            </View>
            {create.error ? <ErrorText error={create.error} /> : null}
            <View style={{ marginTop: 14 }}>
              <Button block title={slot ? 'Confirmar reserva' : 'Elegí un turno'} disabled={!slot} loading={create.isPending} onPress={confirm} />
            </View>
          </>
        ) : (
          <Mute center style={{ marginTop: 14 }}>Elegí una fecha en el calendario.</Mute>
        )}
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
