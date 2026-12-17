/**
 * Servicios pa’ mascotas (fase 14): tipo, mascota, fecha y hora (o noches), indicaciones, total y forma de
 * pago. El total que se muestra es orientativo: el precio final lo calcula la API.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PET_SERVICE_KINDS, type PetBilling, type PetServiceKind } from '@condominio360/shared';
import { api } from '../../../src/api';
import { Pick } from '../../../src/community';
import { addD, bs, laPaz, shortD } from '../../../src/format';
import { Box, Hdr, Mute, Page, Seg } from '../../../src/kit';
import { body, heading, tint, useTheme } from '../../../src/theme';
import { Button, ErrorText, Field, useToast } from '../../../src/ui';

const TIMES = ['07:00', '08:00', '09:00', '10:00', '11:00', '14:00', '15:00', '16:00', '17:00', '18:00'];

export default function MascotasServicios() {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const params = useLocalSearchParams<{ kind?: PetServiceKind; pet?: string }>();
  const home = useQuery({ queryKey: ['pets', 'home'], queryFn: () => api.pets.home() });
  const items = useQuery({ queryKey: ['pets', 'services'], queryFn: () => api.pets.services() });
  const today = laPaz().date;
  const days = Array.from({ length: 14 }, (_, i) => addD(today, i));
  const [kind, setKind] = useState<PetServiceKind>(params.kind ?? 'PASEO');
  const [petId, setPetId] = useState<string>(params.pet ?? '');
  const [itemId, setItemId] = useState('');
  const [date, setDate] = useState(addD(today, 1));
  const [time, setTime] = useState('09:00');
  const [nights, setNights] = useState('2');
  const [notes, setNotes] = useState('');
  const [billing, setBilling] = useState<PetBilling>('EXPENSAS');
  const pets = home.data?.pets ?? [];
  const pet = pets.find((p) => p.id === petId) ?? pets[0];
  const list = (items.data ?? []).filter((i) => i.kind === kind);
  const item = list.find((i) => i.id === itemId) ?? list[0];
  const n = Math.max(1, Math.min(60, Number(nights) || 1));
  const total = item ? (item.period === 'NOCHE' ? item.priceCents * n : item.priceCents) : 0;
  const book = useMutation({
    mutationFn: () =>
      api.pets.book({
        petId: pet!.id,
        itemId: item!.id,
        date,
        ...(item!.period === 'NOCHE' ? { endDate: addD(date, n) } : { time }),
        notes: notes.trim() || undefined,
        billing,
      }),
    onSuccess: (b) => {
      void qc.invalidateQueries({ queryKey: ['pets'] });
      void qc.invalidateQueries({ queryKey: ['finance'] });
      if (b.billing === 'PAGO_AHORA') {
        toast('Reserva solicitada. Pagala pa’ que la confirmen.', 'check');
        router.replace('/(resident)/pagar');
      } else {
        toast('Reserva solicitada. Te avisamos cuando la confirmen.', 'check');
        router.replace({ pathname: '/(resident)/mascotas/[id]', params: { id: b.petId, tab: 'servicios' } });
      }
    },
  });
  if (home.data && !pets.length)
    return (
      <Page>
        <Hdr title="Servicios pa’ mascotas" />
        <Box style={{ alignItems: 'center', gap: 8, shadowOpacity: 0, elevation: 0 }}>
          <Mute center>Primero registrá a tu mascota.</Mute>
          <Button title="Agregar mascota" icon="paw" onPress={() => router.replace('/(resident)/mascotas/nueva')} />
        </Box>
      </Page>
    );
  return (
    <Page>
      <Hdr title="Servicios pa’ mascotas" />
      <Seg style={{ marginHorizontal: 16, marginBottom: 14 }} value={kind} onChange={(k) => { setKind(k); setItemId(''); }} options={PET_SERVICE_KINDS.map((k) => ({ key: k.key, label: k.key === 'BANO_CORTE' ? 'Baño' : k.label }))} />
      <View style={{ marginHorizontal: 16, gap: 12 }}>
        {pets.length > 1 && <Pick label="¿Pa’ quién?" value={pet?.id ?? ''} options={pets.map((p) => ({ key: p.id, label: p.name }))} onChange={setPetId} />}
        <View style={{ gap: 8 }}>
          {list.map((i) => {
            const on = i.id === item?.id;
            return (
              <Pressable
                key={i.id}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                onPress={() => setItemId(i.id)}
                style={{ borderWidth: on ? 2 : 1, borderColor: on ? t.green : t.line, backgroundColor: on ? tint(t.green, 8) : t.card, borderRadius: 18, padding: 14, gap: 2 }}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={[body(15, 700), { color: t.ink, flex: 1 }]}>{i.name}</Text>
                  <Text style={[body(15, 700), { color: t.green }]}>{`${bs(i.priceCents)}${i.period === 'NOCHE' ? '/noche' : ''}`}</Text>
                </View>
                <Text style={[body(13), { color: t.mute }]}>{i.provider}</Text>
                {i.description ? <Text style={[body(13), { color: t.mute }]}>{i.description}</Text> : null}
              </Pressable>
            );
          })}
          {items.data && !list.length && <Mute>Todavía no hay proveedores pa’ este servicio.</Mute>}
        </View>
        {item && (
          <>
            <Pick label={item.period === 'NOCHE' ? 'Llega el' : 'Día'} value={date} options={days.map((d, i) => ({ key: d, label: i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : shortD(d) }))} onChange={setDate} />
            {item.period === 'NOCHE' ? (
              <Field label={`Noches (sale el ${shortD(addD(date, n))})`} value={nights} onChangeText={(x) => setNights(x.replace(/\D/g, ''))} keyboardType="number-pad" maxLength={2} />
            ) : (
              <Pick label="Hora" value={time} options={TIMES.filter((h) => date !== today || Number(h.slice(0, 2)) * 60 > laPaz().minutes)} onChange={setTime} />
            )}
            <Field label="Indicaciones (opcional)" value={notes} onChangeText={setNotes} placeholder="Es miedoso con otros perros" maxLength={300} />
            <Pick
              label="Forma de pago"
              value={billing}
              options={[
                { key: 'EXPENSAS', label: 'A mi cuenta (al terminar)' },
                { key: 'PAGO_AHORA', label: 'Pagar ahora' },
              ]}
              onChange={setBilling}
            />
            <Box style={{ marginHorizontal: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', shadowOpacity: 0, elevation: 0 }}>
              <Text style={[body(15), { color: t.ink }]}>{item.period === 'NOCHE' ? `${n} noche${n > 1 ? 's' : ''} × ${bs(item.priceCents)}` : 'Total'}</Text>
              <Text style={[heading(20), { color: t.ink }]}>{bs(total)}</Text>
            </Box>
            <ErrorText error={book.error} />
            <Button block title={billing === 'PAGO_AHORA' ? 'Reservar y pagar' : 'Reservar'} icon="paw" disabled={!pet || (item.period !== 'NOCHE' && !time)} loading={book.isPending} onPress={() => book.mutate()} />
            <Mute center>Precios de ejemplo. El total final lo confirma el condominio.</Mute>
          </>
        )}
      </View>
      <View style={{ height: 24 }} />
    </Page>
  );
}
