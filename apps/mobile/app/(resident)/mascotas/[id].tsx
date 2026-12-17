/** Ficha de la mascota (fase 14): Resumen | Vacunas | Tratamientos | Servicios. */
import { useEffect, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PetBooking, PetCard, PetTreatment } from '@condominio360/shared';
import { api } from '../../../src/api';
import { Pick, SheetTitle } from '../../../src/community';
import { addD, bs, dateLaPaz, laPaz, shortD, timeLaPaz } from '../../../src/format';
import { Icon } from '../../../src/Icon';
import { Box, Hdr, Item, Mute, Page, Seg } from '../../../src/kit';
import { useSheet } from '../../../src/pay';
import { BookingPill, PetAvatar, petLine, VaccinePill } from '../../../src/pets';
import { takePhoto, uploadPhoto, type LocalPhoto } from '../../../src/photo';
import { body, heading, tint, useTheme } from '../../../src/theme';
import { Button, ErrorText, Field, ProgressBar, useToast } from '../../../src/ui';

type Tab = 'resumen' | 'vacunas' | 'tratamientos' | 'servicios';
const fmtD = (s: string) => s.split('-').reverse().join('/');

function useRefresh() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: ['pets'] });
}

function VaccineSheet({ petId }: { petId: string }) {
  const toast = useToast();
  const refresh = useRefresh();
  const { closeSheet } = useSheet();
  const today = laPaz().date;
  const [f, setF] = useState({ vaccine: '', appliedAt: today, nextAt: addD(today, 365), vetName: '' });
  const [photo, setPhoto] = useState<LocalPhoto | null>(null);
  const [pErr, setPErr] = useState<unknown>(null);
  const save = useMutation({
    mutationFn: async () => {
      const up = photo ? await uploadPhoto(photo, 'carnet.jpg') : null;
      return api.pets.addVaccination(petId, { vaccine: f.vaccine.trim(), appliedAt: f.appliedAt, nextAt: f.nextAt || null, vetName: f.vetName || undefined, proofFileId: up?.id });
    },
    onSuccess: () => {
      refresh();
      closeSheet();
      toast('Vacuna cargada en el carnet.', 'check');
    },
  });
  const ok = f.vaccine.trim().length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(f.appliedAt) && (!f.nextAt || /^\d{4}-\d{2}-\d{2}$/.test(f.nextAt));
  return (
    <View>
      <SheetTitle>Cargar vacuna</SheetTitle>
      <View style={{ gap: 10, marginTop: 10 }}>
        <Field label="Vacuna" value={f.vaccine} onChangeText={(vaccine) => setF({ ...f, vaccine })} placeholder="Antirrábica" maxLength={80} />
        <Field label="Aplicada el (AAAA-MM-DD)" value={f.appliedAt} onChangeText={(appliedAt) => setF({ ...f, appliedAt })} maxLength={10} />
        <Field label="Refuerzo (AAAA-MM-DD, vacío si no tiene)" value={f.nextAt} onChangeText={(nextAt) => setF({ ...f, nextAt })} maxLength={10} />
        <Field label="Veterinaria (opcional)" value={f.vetName} onChangeText={(vetName) => setF({ ...f, vetName })} maxLength={80} />
        {photo ? <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14 }} accessibilityLabel="Foto del carnet" /> : null}
        <Button
          block
          variant="soft"
          icon="camera"
          title={photo ? 'Cambiar foto del carnet' : 'Foto del carnet (opcional)'}
          onPress={async () => {
            setPErr(null);
            try {
              const p = await takePhoto('camera');
              if (p) setPhoto(p);
            } catch (e) {
              setPErr(e);
            }
          }}
        />
        <ErrorText error={pErr ?? save.error} />
        <Button block title="Guardar" disabled={!ok} loading={save.isPending} onPress={() => save.mutate()} />
      </View>
    </View>
  );
}

function TreatmentSheet({ petId }: { petId: string }) {
  const toast = useToast();
  const refresh = useRefresh();
  const { closeSheet } = useSheet();
  const now = laPaz();
  const [f, setF] = useState({ name: '', dose: '', everyHours: '12', days: '5', startDate: now.date, startTime: `${String(Math.floor(now.minutes / 60)).padStart(2, '0')}:00`, notes: '' });
  const save = useMutation({
    mutationFn: () => api.pets.addTreatment(petId, { name: f.name.trim(), dose: f.dose.trim(), everyHours: Number(f.everyHours), days: Number(f.days), startDate: f.startDate, startTime: f.startTime, notes: f.notes || undefined }),
    onSuccess: (tr) => {
      refresh();
      closeSheet();
      toast(`Tratamiento cargado: ${tr.total} dosis. Te avisamos cada una.`, 'check');
    },
  });
  const total = Number(f.everyHours) > 0 ? Math.ceil((Number(f.days) * 24) / Number(f.everyHours)) : 0;
  return (
    <View>
      <SheetTitle>Nuevo tratamiento</SheetTitle>
      <Mute>Cargalo como te lo indicó tu veterinaria. La app arma el calendario de dosis.</Mute>
      <View style={{ gap: 10, marginTop: 10 }}>
        <Field label="Medicamento" value={f.name} onChangeText={(name) => setF({ ...f, name })} placeholder="Antibiótico" maxLength={80} />
        <Field label="Dosis" value={f.dose} onChangeText={(dose) => setF({ ...f, dose })} placeholder="1 comprimido" maxLength={60} />
        <Pick label="Cada" value={f.everyHours} options={['6', '8', '12', '24', '48', '168'].map((h) => ({ key: h, label: h === '168' ? '1 semana' : `${h} h` }))} onChange={(everyHours) => setF({ ...f, everyHours })} />
        <Field label="Durante (días)" value={f.days} onChangeText={(days) => setF({ ...f, days: days.replace(/\D/g, '') })} keyboardType="number-pad" maxLength={2} />
        <Pick label="Empieza" value={f.startDate} options={[0, 1].map((i) => ({ key: addD(now.date, i), label: i ? 'Mañana' : 'Hoy' }))} onChange={(startDate) => setF({ ...f, startDate })} />
        <Field label="Hora de la primera dosis (HH:MM)" value={f.startTime} onChangeText={(startTime) => setF({ ...f, startTime })} maxLength={5} />
        <Field label="Notas (opcional)" value={f.notes} onChangeText={(notes) => setF({ ...f, notes })} maxLength={300} />
        {total > 0 && <Mute>{`${total} dosis en total`}</Mute>}
        <ErrorText error={save.error} />
        <Button block title="Guardar" disabled={!f.name.trim() || !f.dose.trim() || !(Number(f.days) >= 1 && Number(f.days) <= 90) || !/^\d{2}:\d{2}$/.test(f.startTime)} loading={save.isPending} onPress={() => save.mutate()} />
      </View>
    </View>
  );
}

function TreatmentBox({ tr }: { tr: PetTreatment }) {
  const t = useTheme();
  const toast = useToast();
  const refresh = useRefresh();
  const take = useMutation({ mutationFn: (id: string) => api.pets.takeDose(id), onSuccess: () => { refresh(); toast('Dosis marcada.', 'check'); }, onError: (e) => toast(e instanceof Error ? e.message : 'No se pudo marcar', 'alert') });
  const close = useMutation({ mutationFn: () => api.pets.closeTreatment(tr.id), onSuccess: () => { refresh(); toast('Tratamiento cerrado.', 'check'); } });
  const pending = tr.doses.filter((d) => !d.takenAt);
  const next = pending.slice(0, 3);
  return (
    <Box style={{ gap: 8, shadowOpacity: 0, elevation: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Icon name="pill" size={22} color="#0b7a96" />
        <View style={{ flex: 1 }}>
          <Text style={[body(15, 700), { color: t.ink }]}>{tr.name}</Text>
          <Text style={[body(13), { color: t.mute }]}>{`${tr.dose} · cada ${tr.everyHours} h · ${tr.days} días`}</Text>
        </View>
        <Text style={[body(13, 700), { color: t.green }]}>{`${tr.taken}/${tr.total}`}</Text>
      </View>
      <ProgressBar value={tr.total ? (tr.taken / tr.total) * 100 : 0} />
      {tr.closedAt ? (
        <Mute>{`Cerrado el ${shortD(dateLaPaz(tr.closedAt))}`}</Mute>
      ) : (
        <>
          {next.map((d) => (
            <View key={d.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Text style={[body(14), { color: t.ink, flex: 1 }]}>{`${shortD(dateLaPaz(d.dueAt))} · ${timeLaPaz(d.dueAt)}`}</Text>
              <Button small title="Dada" disabled={!d.canMark || take.isPending} onPress={() => take.mutate(d.id)} />
            </View>
          ))}
          {!pending.length && <Mute>¡Todas las dosis dadas!</Mute>}
          <Mute>La dosis se marca desde 2 horas antes de su hora.</Mute>
          <Button small variant="soft" title="Cerrar tratamiento" loading={close.isPending} onPress={() => close.mutate()} />
        </>
      )}
    </Box>
  );
}

function BookingBox({ b }: { b: PetBooking }) {
  const t = useTheme();
  const toast = useToast();
  const refresh = useRefresh();
  const cancel = useMutation({ mutationFn: () => api.pets.cancelBooking(b.id), onSuccess: () => { refresh(); toast('Reserva cancelada.', 'check'); }, onError: (e) => toast(e instanceof Error ? e.message : 'No se pudo cancelar', 'alert') });
  const rate = useMutation({ mutationFn: (n: number) => api.pets.rateBooking(b.id, n), onSuccess: () => { refresh(); toast('¡Gracias por calificar!', 'star'); } });
  return (
    <Box style={{ gap: 6, shadowOpacity: 0, elevation: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <Text style={[body(15, 700), { color: t.ink }]}>{b.itemName}</Text>
          <Text style={[body(13), { color: t.mute }]}>{`${b.provider} · ${shortD(dateLaPaz(b.startAt))}${b.nights ? ` · ${b.nights} noche${b.nights > 1 ? 's' : ''}` : ` · ${timeLaPaz(b.startAt)}`}`}</Text>
        </View>
        <BookingPill s={b.status} />
      </View>
      <Text style={[body(14, 700), { color: t.ink }]}>{`${bs(b.priceCents)} · ${b.billing === 'EXPENSAS' ? 'a tu cuenta al terminar' : b.paid ? 'pagado' : 'pago pendiente'}`}</Text>
      {b.assignedTo ? <Mute>{`A cargo de ${b.assignedTo}`}</Mute> : null}
      {b.report ? <Mute>{b.report}</Mute> : null}
      {b.billing === 'PAGO_AHORA' && b.paid === false && b.status === 'SOLICITADA' && <Button small title="Pagar ahora" icon="pay" onPress={() => router.push('/(resident)/pagar')} />}
      {(b.status === 'SOLICITADA' || b.status === 'CONFIRMADA') && <Button small variant="soft" title="Cancelar reserva" loading={cancel.isPending} onPress={() => cancel.mutate()} />}
      {b.status === 'FINALIZADA' && (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
          <Text style={[body(13), { color: t.mute }]}>{b.rating ? 'Tu calificación:' : '¿Qué tal estuvo?'}</Text>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} accessibilityRole="button" accessibilityLabel={`${n} estrellas`} disabled={!!b.rating || rate.isPending} onPress={() => rate.mutate(n)}>
              <Icon name="star" size={24} color={t.sun} fill={(b.rating ?? 0) >= n ? t.sun : 'none'} />
            </Pressable>
          ))}
        </View>
      )}
    </Box>
  );
}

function Resumen({ c }: { c: PetCard }) {
  const t = useTheme();
  const toast = useToast();
  const refresh = useRefresh();
  const p = c.pet;
  const [pErr, setPErr] = useState<unknown>(null);
  const photo = useMutation({
    mutationFn: async (src: 'camera' | 'library') => {
      const ph = await takePhoto(src);
      if (!ph) return null;
      const up = await uploadPhoto(ph, 'mascota.jpg');
      return api.pets.setPhoto(p.id, up.id);
    },
    onSuccess: (r) => {
      if (r) {
        refresh();
        toast('Foto actualizada.', 'check');
      }
    },
    onError: setPErr,
  });
  const off = useMutation({
    mutationFn: () => api.pets.update(p.id, { active: false }),
    onSuccess: () => {
      refresh();
      toast(`${p.name} quedó dado de baja.`, 'check');
      router.back();
    },
  });
  const rows: [string, string | null][] = [
    ['Sexo', p.sex === 'MACHO' ? 'Macho' : p.sex === 'HEMBRA' ? 'Hembra' : null],
    ['Esterilizada', p.sterilized === null ? null : p.sterilized ? 'Sí' : 'No'],
    ['Nacimiento', p.birthDate ? fmtD(p.birthDate) : null],
    ['Microchip', p.microchip],
    ['Alergias', p.allergies],
    ['Registro municipal', p.municipalRegistry],
  ];
  return (
    <View style={{ gap: 12 }}>
      <Box style={{ gap: 8, shadowOpacity: 0, elevation: 0 }}>
        {rows.map(([k, v]) => (
          <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
            <Text style={[body(14), { color: t.mute }]}>{k}</Text>
            <Text style={[body(14, 600), { color: t.ink, flexShrink: 1, textAlign: 'right' }]}>{v ?? '—'}</Text>
          </View>
        ))}
      </Box>
      <View style={{ flexDirection: 'row', gap: 8, marginHorizontal: 16 }}>
        <View style={{ flex: 1 }}><Button block variant="soft" icon="camera" title="Cambiar foto" loading={photo.isPending} onPress={() => photo.mutate('camera')} /></View>
        <Button variant="soft" title="Galería" onPress={() => photo.mutate('library')} />
      </View>
      <View style={{ marginHorizontal: 16, gap: 8 }}>
        <ErrorText error={pErr ?? off.error} />
        <Button block variant="soft" title="Dar de baja" loading={off.isPending} onPress={() => off.mutate()} />
      </View>
    </View>
  );
}

export default function MascotaFicha() {
  const t = useTheme();
  const { sheet } = useSheet();
  const { id, tab } = useLocalSearchParams<{ id: string; tab?: Tab }>();
  const [v, setV] = useState<Tab>(tab ?? 'resumen');
  useEffect(() => {
    if (tab) setV(tab);
  }, [tab]);
  const q = useQuery({ queryKey: ['pets', 'card', id], queryFn: () => api.pets.card(id) });
  const c = q.data;
  if (!c) return <Page><Hdr title="" />{q.error ? <View style={{ marginHorizontal: 16 }}><ErrorText error={q.error} /></View> : null}</Page>;
  const p = c.pet;
  return (
    <Page>
      <Hdr title={p.name} />
      <View style={{ marginHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: tint(t.green, 10), borderRadius: 22, padding: 14 }}>
        <PetAvatar pet={p} size={72} />
        <View style={{ flex: 1 }}>
          <Text style={[heading(22), { color: t.ink }]}>{p.name}</Text>
          <Text style={[body(14), { color: t.mute }]}>{petLine(p)}</Text>
          <Text style={[body(13), { color: t.mute }]}>{`Casa ${p.unitCode}`}</Text>
        </View>
      </View>
      <Seg
        style={{ marginHorizontal: 16, marginTop: 14, marginBottom: 14 }}
        value={v}
        onChange={setV}
        options={[
          { key: 'resumen', label: 'Resumen' },
          { key: 'vacunas', label: 'Vacunas' },
          { key: 'tratamientos', label: 'Tratam.' },
          { key: 'servicios', label: 'Servicios' },
        ]}
      />
      {v === 'resumen' && <Resumen c={c} />}
      {v === 'vacunas' && (
        <View style={{ gap: 10, marginHorizontal: 16 }}>
          <Button block icon="syringe" title="Cargar vacuna" onPress={() => sheet(<VaccineSheet petId={p.id} />)} />
          {c.vaccinations.map((x) => (
            <Item
              key={x.id}
              lead={<View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: tint(t.red, 12), alignItems: 'center', justifyContent: 'center' }}><Icon name="syringe" size={22} color={t.red} /></View>}
              title={x.vaccine}
              sub={`Aplicada ${fmtD(x.appliedAt)}${x.nextAt ? ` · refuerzo ${fmtD(x.nextAt)}` : ''}${x.vetName ? ` · ${x.vetName}` : ''}`}
              end={<VaccinePill s={x.status} />}
            />
          ))}
          {!c.vaccinations.length && <Mute>Todavía no cargaste vacunas. Sacale foto al carnet y tenelo siempre a mano.</Mute>}
        </View>
      )}
      {v === 'tratamientos' && (
        <View style={{ gap: 10 }}>
          <View style={{ marginHorizontal: 16 }}>
            <Button block icon="pill" title="Nuevo tratamiento" onPress={() => sheet(<TreatmentSheet petId={p.id} />)} />
          </View>
          {c.treatments.map((tr) => <TreatmentBox key={tr.id} tr={tr} />)}
          {!c.treatments.length && <Mute style={{ marginHorizontal: 20 }}>Sin tratamientos. Cargá desparasitaciones y remedios pa’ que te avisemos cada dosis.</Mute>}
        </View>
      )}
      {v === 'servicios' && (
        <View style={{ gap: 10 }}>
          <View style={{ marginHorizontal: 16 }}>
            <Button block icon="paw" title="Reservar servicio" onPress={() => router.push({ pathname: '/(resident)/mascotas/servicios', params: { pet: p.id } })} />
          </View>
          {c.bookings.map((b) => <BookingBox key={b.id} b={b} />)}
          {!c.bookings.length && <Mute style={{ marginHorizontal: 20 }}>Sin reservas todavía.</Mute>}
        </View>
      )}
      <View style={{ height: 24 }} />
    </Page>
  );
}
