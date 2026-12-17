/**
 * EcoResidente (fase 12, extensión aprobada — docs/EXTENSIONES-FASE-9.md): registro de acciones sostenibles
 * por residente. Mismos tokens y piezas del prototipo (Box, Item, Ico, hojas, toasts, Toggle).
 */
import { useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ECO_CATEGORIES, type EcoAction, type EcoCategory, type EcoLog } from '@condominio360/shared';
import { api } from './api';
import { Pick, SheetTitle } from './community';
import { addD, cap1, fmt, laPaz, shortD } from './format';
import { Note } from './green';
import { Icon, type IconName } from './Icon';
import { Box, H3, Ico, Item, Mute, Pill, Toggle } from './kit';
import { useSheet } from './pay';
import { takePhoto, uploadPhoto, type LocalPhoto } from './photo';
import { body, heading, tint, useTheme } from './theme';
import { Button, ErrorText, Field, ProgressBar, useToast } from './ui';

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const monthName = (ym: string) => `${cap1(MONTHS[Number(ym.slice(5, 7)) - 1])} ${ym.slice(0, 4)}`;
const catOf = (k: EcoCategory) => ECO_CATEGORIES.find((c) => c.key === k)!;
const num = (s: string) => Number(s.replace(',', '.'));
const qty = (n: number, unit: string) => `${fmt(n, n % 1 ? 1 : 0)} ${unit}`;

function useEcoRefresh() {
  const qc = useQueryClient();
  return () => {
    void qc.invalidateQueries({ queryKey: ['eco'] });
    void qc.invalidateQueries({ queryKey: ['green'] });
  };
}

/** Hoja «Registrá una acción»: categoría → acción → cantidad, fecha y foto. */
function LogSheet() {
  const t = useTheme();
  const toast = useToast();
  const refresh = useEcoRefresh();
  const { closeSheet } = useSheet();
  const actions = useQuery({ queryKey: ['eco', 'actions'], queryFn: () => api.eco.actions() });
  const [cat, setCat] = useState<EcoCategory | null>(null);
  const [a, setA] = useState<EcoAction | null>(null);
  const [q, setQ] = useState('');
  const today = laPaz().date;
  const days = [0, 1, 2, 3, 4, 5, 6].map((i) => addD(today, -i));
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<LocalPhoto | null>(null);
  const [pErr, setPErr] = useState<unknown>(null);
  const n = num(q);
  const valid = !!a && n > 0 && (!a.requiresProof || !!photo);
  const save = useMutation({
    mutationFn: async () => {
      const up = photo ? await uploadPhoto(photo, 'eco.jpg') : null;
      return api.eco.log({ actionId: a!.id, quantity: n, date, note: note.trim() || undefined, photoFileId: up?.id });
    },
    onSuccess: (l) => {
      refresh();
      closeSheet();
      toast(l.status === 'PENDIENTE' ? 'Registrado. Administración valida la foto y suma tus puntos.' : `¡Bien ahí! +${l.points} puntos · ${fmt(l.co2eKg, 1)} kg CO₂e`, 'leaf');
    },
  });
  const shoot = async (src: 'camera' | 'library') => {
    setPErr(null);
    try {
      const p = await takePhoto(src);
      if (p) setPhoto(p);
    } catch (e) {
      setPErr(e);
    }
  };

  if (!cat) {
    return (
      <View>
        <SheetTitle>Registrá una acción</SheetTitle>
        <Mute>¿Qué hiciste por el planeta?</Mute>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 12 }}>
          {ECO_CATEGORIES.map((c) => (
            <Pressable
              key={c.key}
              accessibilityRole="button"
              onPress={() => setCat(c.key)}
              style={{ width: '47%', flexGrow: 1, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 18, padding: 14, gap: 8 }}
            >
              <Ico icon={c.icon as IconName} color={t.green} size={42} />
              <Text style={[body(14, 700), { color: t.ink }]}>{c.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>
    );
  }
  if (!a) {
    const list = (actions.data ?? []).filter((x) => x.category === cat);
    return (
      <View>
        <SheetTitle>{catOf(cat).label}</SheetTitle>
        <View style={{ gap: 10, marginTop: 12 }}>
          {list.map((x) => (
            <Item
              key={x.id}
              lead={<Ico icon={catOf(cat).icon as IconName} color={t.green} />}
              title={x.label}
              sub={`por ${x.unit} · ${fmt(x.co2eKgPerUnit, x.co2eKgPerUnit < 1 ? 2 : 0)} kg CO₂e${x.requiresProof ? ' · con foto' : ''}`}
              end={<Text style={[body(15), { color: t.mute }]}>›</Text>}
              onPress={() => setA(x)}
            />
          ))}
          {actions.error ? <ErrorText error={actions.error} /> : null}
          <Button block variant="soft" title="Volver" onPress={() => setCat(null)} />
        </View>
      </View>
    );
  }
  const est = n > 0 ? { co2: a.co2eKgPerUnit * n, pts: Math.round(a.pointsPerUnit * n) } : null;
  return (
    <View>
      <SheetTitle>{a.label}</SheetTitle>
      <Mute>{a.requiresProof ? 'Pide una foto de respaldo: administración la valida y recién ahí suma.' : catOf(a.category).label}</Mute>
      <View style={{ gap: 12, marginTop: 12 }}>
        <Field label={`Cantidad (${a.unit})`} value={q} onChangeText={setQ} keyboardType="decimal-pad" placeholder={a.unit === 'kg' ? 'Ej. 3,5' : 'Ej. 1'} />
        <Pick label="¿Cuándo?" value={date} options={days.map((d, i) => ({ key: d, label: i === 0 ? 'Hoy' : i === 1 ? 'Ayer' : shortD(d) }))} onChange={setDate} />
        <Field label="Nota (opcional)" value={note} onChangeText={setNote} placeholder="Ej. llevé el cartón al punto verde" />
        {photo ? (
          <View style={{ gap: 8 }}>
            <Image source={{ uri: photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14, backgroundColor: t.line }} accessibilityLabel="Foto de respaldo" />
            <Button small variant="soft" icon="camera" title="Cambiar foto" onPress={() => void shoot('camera')} />
          </View>
        ) : (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}><Button block variant={a.requiresProof ? 'pri' : 'soft'} icon="camera" title={a.requiresProof ? 'Sacar foto' : 'Foto (opcional)'} onPress={() => void shoot('camera')} /></View>
            <Button variant="soft" title="Galería" onPress={() => void shoot('library')} />
          </View>
        )}
        {est && (
          <View style={{ backgroundColor: tint(t.green, 12), borderRadius: 14, padding: 12 }}>
            <Text style={[body(14, 600), { color: t.ink }]}>{`≈ ${fmt(est.co2, est.co2 < 1 ? 2 : 1)} kg CO₂e evitados · +${est.pts} puntos`}</Text>
            <Text style={[body(12), { color: t.mute }]}>Estimado con factores de ejemplo.</Text>
          </View>
        )}
        <ErrorText error={pErr ?? save.error} />
        <Button block title="Registrar" disabled={!valid} loading={save.isPending} onPress={() => save.mutate()} />
        <Button block variant="soft" title="Elegir otra acción" onPress={() => setA(null)} />
      </View>
    </View>
  );
}

/** Hoja de un registro: corregir la cantidad o borrarlo (48 h). */
function LogDetailSheet({ l }: { l: EcoLog }) {
  const t = useTheme();
  const toast = useToast();
  const refresh = useEcoRefresh();
  const { closeSheet } = useSheet();
  const [q, setQ] = useState(String(l.quantity).replace('.', ','));
  const upd = useMutation({
    mutationFn: () => api.eco.updateLog(l.id, { quantity: num(q) }),
    onSuccess: () => {
      refresh();
      closeSheet();
      toast('Registro corregido.', 'check');
    },
  });
  const del = useMutation({
    mutationFn: () => api.eco.deleteLog(l.id),
    onSuccess: () => {
      refresh();
      closeSheet();
      toast('Registro borrado.', 'check');
    },
  });
  return (
    <View>
      <SheetTitle>{l.actionLabel}</SheetTitle>
      <Mute>{`${shortD(l.date)} · ${fmt(l.co2eKg, 1)} kg CO₂e · ${l.points} puntos`}</Mute>
      {l.photoUrl ? <Image source={{ uri: l.photoUrl }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: 14, marginTop: 10, backgroundColor: t.line }} accessibilityLabel="Foto de respaldo" /> : null}
      {l.note ? <Text style={[body(14), { color: t.ink, marginTop: 8 }]}>{l.note}</Text> : null}
      {l.reviewNote ? <Text style={[body(13), { color: t.red, marginTop: 6 }]}>{`Administración: ${l.reviewNote}`}</Text> : null}
      {l.editable ? (
        <View style={{ gap: 10, marginTop: 12 }}>
          <Field label={`Cantidad (${l.unit})`} value={q} onChangeText={setQ} keyboardType="decimal-pad" />
          <ErrorText error={upd.error ?? del.error} />
          <Button block title="Guardar" disabled={!(num(q) > 0)} loading={upd.isPending} onPress={() => upd.mutate()} />
          <Button block variant="soft" title="Borrar registro" loading={del.isPending} onPress={() => del.mutate()} />
          <Mute center>Podés corregir o borrar durante 48 h.</Mute>
        </View>
      ) : (
        <View style={{ marginTop: 12 }}>
          <Button block variant="soft" title="Cerrar" onPress={closeSheet} />
        </View>
      )}
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, backgroundColor: '#ffffff1f', borderRadius: 14, padding: 10 }}>
      <Text style={[heading(17, 800), { color: '#fff' }]} numberOfLines={1}>{value}</Text>
      <Text style={[body(11), { color: '#fff', opacity: 0.88 }]}>{label}</Text>
    </View>
  );
}

/** Pestaña EcoResidente de Verde. */
export function EcoResidente() {
  const t = useTheme();
  const { sheet } = useSheet();
  const toast = useToast();
  const refresh = useEcoRefresh();
  const s = useQuery({ queryKey: ['eco', 'summary'], queryFn: () => api.eco.summary() });
  const logs = useQuery({ queryKey: ['eco', 'logs'], queryFn: () => api.eco.logs() });
  const opt = useMutation({
    mutationFn: (v: boolean) => api.eco.setRanking(v),
    onSuccess: (r) => {
      refresh();
      toast(r.rankingOptIn ? 'Tu unidad aparece en el ranking.' : 'Tu unidad ya no aparece en el ranking.', 'star');
    },
  });
  const byMonth = useMemo(() => {
    const m = new Map<string, EcoLog[]>();
    for (const l of logs.data ?? []) m.set(l.date.slice(0, 7), [...(m.get(l.date.slice(0, 7)) ?? []), l]);
    return [...m.entries()];
  }, [logs.data]);
  const d = s.data;
  const status = (l: EcoLog) =>
    l.status === 'PENDIENTE' ? <Pill label="Por validar" bg={tint(t.sun, 20)} color={t.waitInk} /> : l.status === 'RECHAZADO' ? <Pill label="No validada" bg={tint(t.red, 15)} color={t.red} /> : <Pill label={`+${l.points}`} bg={tint(t.green, 15)} color={t.green} />;

  return (
    <View>
      <LinearGradient colors={['#0b4f5c', '#18764a']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ borderRadius: 24, padding: 18, marginHorizontal: 16, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -18, bottom: -18, opacity: 0.22 }}>
          <Icon name="drop" size={140} color="#fff" strokeWidth={1.2} />
        </View>
        <Text style={[body(13), { color: '#fff', opacity: 0.9 }]}>Mi impacto</Text>
        <Text style={[heading(40, 800), { color: '#fff', lineHeight: 52 }]}>{`${d?.mine.points ?? 0} puntos`}</Text>
        <Text style={[body(13), { color: '#fff', opacity: 0.9 }]}>{d?.mine.streakWeeks ? `Racha de ${d.mine.streakWeeks} semana${d.mine.streakWeeks > 1 ? 's' : ''} seguidas 🔥` : 'Registrá algo esta semana y arrancá tu racha'}</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          <Stat label="kg CO₂e evitados" value={fmt(d?.mine.co2eKg ?? 0, 1)} />
          <Stat label="litros de agua" value={fmt(d?.mine.waterL ?? 0, 0)} />
          <Stat label="kWh ahorrados" value={fmt((d?.mine.energyWh ?? 0) / 1000, 0)} />
        </View>
        {!!d?.mine.pending && <Text style={[body(12), { color: '#fff', opacity: 0.9, marginTop: 10 }]}>{`${d.mine.pending} acción${d.mine.pending > 1 ? 'es' : ''} esperando validación`}</Text>}
      </LinearGradient>
      <View style={{ marginHorizontal: 16, marginTop: 12 }}>
        <Button block icon="leaf" title="Registrá una acción" onPress={() => sheet(<LogSheet />)} />
      </View>
      {s.error ? <View style={{ marginHorizontal: 16 }}><ErrorText error={s.error} /></View> : null}

      {!!d?.challenges.length && (
        <>
          <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Retos del mes</H3>
          <View style={{ gap: 10, marginHorizontal: 16 }}>
            {d.challenges.map((c) => (
              <View key={c.id} style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, padding: 14, gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
                  <Text style={[body(15, 700), { color: t.ink, flex: 1 }]}>{c.title}</Text>
                  {c.pct >= 100 ? <Pill label="¡Logrado!" bg={tint(t.green, 15)} color={t.green} /> : <Text style={[body(13, 700), { color: t.green }]}>{`${c.pct} %`}</Text>}
                </View>
                <ProgressBar value={c.pct} />
                <Mute>{`${qty(c.done, c.unit)} de ${qty(c.target, c.unit)} entre todos · hasta el ${shortD(c.endDate)}`}</Mute>
              </View>
            ))}
          </View>
        </>
      )}

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Ranking de unidades</H3>
      <Box style={{ gap: 8, shadowOpacity: 0, elevation: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Text style={[body(14), { color: t.ink, flex: 1 }]}>Mostrar mi unidad en el ranking</Text>
          <Toggle on={!!d?.rankingOptIn} label="Mostrar mi unidad en el ranking" onPress={() => d && opt.mutate(!d.rankingOptIn)} />
        </View>
        {(d?.ranking ?? []).map((r, i) => (
          <View key={r.unitCode} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Text style={[heading(15, 800), { color: i < 3 ? t.sun : t.mute, width: 22 }]}>{i + 1}</Text>
            <Text style={[body(14, r.mine ? 700 : 500), { color: r.mine ? t.green : t.ink, flex: 1 }]}>{r.mine ? `${r.unitCode} · tu casa` : r.unitCode}</Text>
            <Text style={[body(14, 700), { color: t.ink, fontVariant: ['tabular-nums'] }]}>{`${r.points} pts`}</Text>
          </View>
        ))}
        {d && !d.ranking.length && <Mute>Todavía ninguna unidad se sumó al ranking.</Mute>}
        <Mute>Es voluntario: sólo aparecen las unidades que lo activan.</Mute>
      </Box>

      {!!d?.byCategory.length && (
        <>
          <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Por categoría</H3>
          <Box style={{ gap: 9, shadowOpacity: 0, elevation: 0 }}>
            {ECO_CATEGORIES.map((c) => {
              const v = d.byCategory.find((x) => x.category === c.key);
              if (!v) return null;
              return (
                <View key={c.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Icon name={c.icon as IconName} size={20} color={t.green} />
                  <Text style={[body(13), { color: t.ink, flex: 1 }]}>{c.label}</Text>
                  <Text style={[body(13), { color: t.ink, fontVariant: ['tabular-nums'] }]}>{`${fmt(v.co2eKg, 1)} kg · ${v.points} pts`}</Text>
                </View>
              );
            })}
          </Box>
        </>
      )}

      <H3 style={{ marginTop: 22, marginBottom: 10, marginHorizontal: 20 }}>Historial</H3>
      {byMonth.map(([m, list]) => (
        <View key={m}>
          <Text style={[body(13, 700), { color: t.mute, marginHorizontal: 20, marginBottom: 6, marginTop: 4 }]}>{monthName(m)}</Text>
          <View style={{ gap: 10, marginHorizontal: 16, marginBottom: 10 }}>
            {list.map((l) => (
              <Item
                key={l.id}
                lead={<Ico icon={(l.source === 'SMART_CHARGE' ? 'bolt' : catOf(l.category).icon) as IconName} color={t.green} />}
                title={`${l.actionLabel} · ${qty(l.quantity, l.unit)}`}
                sub={`${shortD(l.date)} · ${fmt(l.co2eKg, l.co2eKg < 1 ? 2 : 1)} kg CO₂e${l.source === 'SMART_CHARGE' ? ' · SMART CHARGE' : ''}`}
                end={status(l)}
                onPress={() => sheet(<LogDetailSheet l={l} />)}
              />
            ))}
          </View>
        </View>
      ))}
      {logs.data && !logs.data.length && <Mute style={{ marginHorizontal: 20 }}>Todavía no registraste acciones. ¡Arrancá hoy!</Mute>}
      <Note>Puntos y CO₂e son estimados con factores de ejemplo que configura la administración. Es un registro de hábitos del condominio: no constituye créditos de carbono.</Note>
    </View>
  );
}
