/**
 * Piezas de la fase 6 (Reservar y Más) portadas del prototipo app v0.3: `camScene`, `evItem`, hoja `event`
 * (¡Voy!), `callgate` (Llamando a portería…), `incident` (Reportar a seguridad) y el selector de los `<select>`.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { CommunityEvent, EmergencyKind, EventKind } from '@condominio360/shared';
import { api } from './api';
import { useAuth } from './auth';
import { spaceSvg } from './art';
import { cap1, dateLaPaz, dayNum, fmt, laPaz, longDate, monShort } from './format';
import { Icon } from './Icon';
import { DateBox, Item, Mute, Pill } from './kit';
import { useSheet } from './pay';
import { body, heading, tint, useTheme } from './theme';
import { Button, ErrorText, Field, useToast } from './ui';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** `camScene(k)`: escena simulada de cada cámara (viewBox 320×200). */
export function camScene(k: string): string {
  const sky = '<rect width="320" height="200" fill="#a7cdd5"/>';
  const ground = '#5b8a5e';
  const inner = (svg: string) => svg.replace(/^<svg[^>]*>|<\/svg>$/g, '');
  const SC: Record<string, string> = {
    porteria: `${sky}<rect y="120" width="320" height="80" fill="#8e8c86"/><rect y="112" width="320" height="10" fill="${ground}"/><rect x="20" y="62" width="60" height="58" fill="#efe9dc"/><rect x="14" y="56" width="72" height="8" fill="#4a4f52"/><rect x="30" y="76" width="40" height="22" fill="#88b9cc"/><rect x="96" y="96" width="10" height="26" fill="#3b4245"/><rect x="104" y="98" width="150" height="5" fill="#d9d4c8"/><rect x="150" y="98" width="20" height="5" fill="#c23a22"/><g><rect x="0" y="146" width="70" height="22" rx="7" fill="#e8e8e8"/><rect x="12" y="134" width="40" height="16" rx="5" fill="#cfd8dc"/><circle cx="16" cy="170" r="7" fill="#222"/><circle cx="54" cy="170" r="7" fill="#222"/></g>`,
    piscina: inner(spaceSvg('piscina')),
    parqueo: `<rect width="320" height="200" fill="#6f6d68"/><rect width="320" height="34" fill="#4a4f52"/>${range(4)
      .map((i) => `<rect x="${20 + i * 76}" y="60" width="3" height="110" fill="#f2efe4"/>`)
      .join('')}${range(3)
      .map((i) => `<g><rect x="${36 + i * 76}" y="40" width="12" height="26" rx="3" fill="#2b3134"/><circle cx="${42 + i * 76}" cy="48" r="3" fill="#36d4e7"/></g>`)
      .join('')}<g><rect x="30" y="96" width="54" height="64" rx="12" fill="#e6e1d6"/><rect x="38" y="104" width="38" height="20" rx="5" fill="#9bb4bf"/></g><g><rect x="182" y="96" width="54" height="64" rx="12" fill="#2f4f8f"/><rect x="190" y="104" width="38" height="20" rx="5" fill="#9bb4bf"/></g><g transform="translate(262 120)"><circle cx="0" cy="34" r="10" fill="none" stroke="#222" stroke-width="5"/><circle cx="40" cy="34" r="10" fill="none" stroke="#222" stroke-width="5"/><path d="M0 34h18l8-18h10l4 18" stroke="#cf3d84" stroke-width="6" fill="none"/></g>`,
    juegos: inner(spaceSvg('juegos')),
    peatonal: `${sky}<rect y="110" width="320" height="90" fill="${ground}"/><path d="M130 200 L170 110 L190 110 L230 200Z" fill="#d8d1c2"/><circle cx="50" cy="80" r="38" fill="#9b59b6"/><rect x="46" y="100" width="8" height="40" fill="#7d6a4e"/><circle cx="270" cy="84" r="30" fill="#f5c142"/><rect x="266" y="100" width="8" height="34" fill="#7d6a4e"/><g transform="translate(160 0)"><circle cx="0" cy="134" r="6" fill="#6b4a32"/><rect x="-6" y="140" width="12" height="22" rx="5" fill="#1f5fcf"/><rect x="-5" y="160" width="4" height="14" fill="#333"/><rect x="1" y="160" width="4" height="14" fill="#333"/></g>`,
  };
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">${SC[k] ?? sky}<rect width="320" height="200" fill="#000" opacity=".08"/></svg>`;
}

/** Clave de ilustración de un área común por su nombre (`spacePic`). */
export function areaKey(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('salón') || n.includes('salon')) return 'salon';
  if (n.includes('juego')) return 'juegos';
  if (n.includes('churras')) return 'churrasquera';
  if (n.includes('piscina')) return 'piscina';
  return n;
}

/** Orden de `Object.keys(AREAS)` en el prototipo; las áreas que no están en él van después, en el orden de la API. */
const AREA_ORDER = ['salon', 'juegos', 'churrasquera', 'piscina'];
export function byPrototypeOrder<T extends { name: string }>(areas: T[]): T[] {
  const rank = (a: T) => {
    const i = AREA_ORDER.indexOf(areaKey(a.name));
    return i < 0 ? AREA_ORDER.length : i;
  };
  return areas.map((a, i) => ({ a, i })).sort((x, y) => rank(x.a) - rank(y.a) || x.i - y.i).map((x) => x.a);
}

/** Título de hoja (`#sheet h2`). */
export function SheetTitle({ children, center }: { children: ReactNode; center?: boolean }) {
  const t = useTheme();
  return <Text style={[heading(19), { color: t.ink, marginBottom: 4, textAlign: center ? 'center' : 'left' }]}>{children}</Text>;
}

/** `<select>` del prototipo como fila de opciones (`.seg`). */
export function Pick<K extends string>({ label, value, options, onChange }: { label: string; value: K; options: readonly K[] | { key: K; label: string }[]; onChange: (k: K) => void }) {
  const t = useTheme();
  const opts = (options as (K | { key: K; label: string })[]).map((o) => (typeof o === 'string' ? { key: o, label: o } : o));
  return (
    <View style={{ gap: 5 }}>
      <Text style={[body(13, 600), { color: t.mute }]}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {opts.map((o) => {
          const on = o.key === value;
          return (
            <Pressable key={o.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(o.key)} style={{ borderWidth: 1, borderColor: on ? t.ink : t.line, backgroundColor: on ? t.ink : t.card, borderRadius: 999, paddingHorizontal: 15, minHeight: 40, justifyContent: 'center' }}>
              <Text style={[body(14, 600), { color: on ? t.bg : t.ink }]}>{o.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const KIND_LABEL: Record<EventKind, string> = { AVISO: 'Aviso', ASAMBLEA: 'Asamblea', ACTIVIDAD: 'Actividad', VERDE: 'Verde' };

/** Chip de `evItem`: aviso (sol), asamblea (info), verde (ok); en actividades, «Voy» si confirmaste. */
export function useEvChip() {
  const t = useTheme();
  return (kind: EventKind | 'mio' | 'carga', going?: boolean): [string, string, string] | undefined => {
    if (kind === 'AVISO') return ['Aviso', tint(t.sun, 20), t.waitInk];
    if (kind === 'ASAMBLEA') return ['Asamblea', tint(t.cyan, 15), t.cyan];
    if (kind === 'mio') return ['Mi reserva', tint(t.pink, 15), t.pink];
    if (kind === 'carga') return ['Carga', tint(t.cyan, 15), t.cyan];
    if (kind === 'VERDE') return ['Verde', tint(t.green, 15), t.green];
    return going ? ['Voy', tint(t.green, 15), t.green] : undefined;
  };
}

/** `evItem(e)`: fecha, título, horario · lugar y chip. */
export function EvItem({ e, onPress }: { e: CommunityEvent; onPress?: () => void }) {
  const chip = useEvChip()(e.kind, e.going);
  const { sheet } = useSheet();
  const d = dateLaPaz(e.startsAt);
  return (
    <Item
      lead={<DateBox day={dayNum(d)} mon={monShort(d)} />}
      title={e.title}
      sub={`${e.timeLabel} · ${e.place}`}
      end={chip ? <Pill label={chip[0]} bg={chip[1]} color={chip[2]} /> : undefined}
      onPress={onPress ?? (() => sheet(<EventSheet e={e} />))}
    />
  );
}

/** Hoja `event`: detalle; en asambleas, orden del día; en actividades, «¡Voy!» / «Ya no voy». */
export function EventSheet({ e }: { e: CommunityEvent }) {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const { closeSheet } = useSheet();
  const { unitId } = useAuth();
  const units = useQuery({ queryKey: ['units', 'mine'], queryFn: api.units.mine, enabled: e.kind === 'ASAMBLEA' && !!unitId });
  const chip = useEvChip()(e.kind, false) ?? ['Actividad', tint(t.cyan, 15), t.cyan];
  const act = e.kind !== 'AVISO';
  const going = useMutation({
    mutationFn: () => api.agenda.going(e.id, !e.going),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['agenda'] });
      closeSheet();
      toast(r.going ? 'Agendado. ¡Nos vemos ahí!' : 'Lo sacamos de tu agenda.', 'agenda');
    },
  });
  const u = units.data?.find((x) => x.id === unitId);
  const coef = u ? u.coefficient * 100 : null;
  return (
    <View>
      <View style={{ alignSelf: 'flex-start' }}>
        <Pill label={e.kind === 'ACTIVIDAD' ? KIND_LABEL.ACTIVIDAD : chip[0]} bg={chip[1]} color={chip[2]} />
      </View>
      <Text style={[heading(19), { color: t.ink, marginTop: 10, marginBottom: 4 }]}>{e.title}</Text>
      <Mute>{`${cap1(longDate(dateLaPaz(e.startsAt)))} · ${e.timeLabel}\n${e.place}`}</Mute>
      {e.kind === 'ASAMBLEA' && (
        <>
          <View style={{ backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 22, padding: 16, marginVertical: 12 }}>
            <Text style={[body(15, 700), { color: t.ink }]}>Orden del día</Text>
            {e.agendaItems.map((x, i) => (
              <Text key={i} style={[body(14), { color: t.ink, marginTop: i ? 2 : 8 }]}>{`${i + 1}. ${x}`}</Text>
            ))}
          </View>
          <Mute>{`Votás desde la app durante la asamblea; tu voto pesa según tu coeficiente${coef != null ? ` (${fmt(coef, 3)} %)` : ''}.`}</Mute>
        </>
      )}
      {e.kind === 'AVISO' && <Mute style={{ marginTop: 10 }}>Te avisamos un día antes.</Mute>}
      {going.error ? <ErrorText error={going.error} /> : null}
      {act && (
        <View style={{ marginTop: 14 }}>
          <Button block variant={e.going ? 'soft' : 'pri'} title={e.going ? 'Ya no voy' : '¡Voy!'} loading={going.isPending} onPress={() => going.mutate()} />
        </View>
      )}
      <View style={{ marginTop: 8 }}>
        <Button block variant="soft" title="Cerrar" onPress={closeSheet} />
      </View>
    </View>
  );
}

const RING = require('../assets/sounds/ring.wav') as number;

/** Abre el marcador del teléfono con el número (sin espacios ni guiones). */
export const dial = (phone: string) => Linking.openURL(`tel:${phone.replace(/[\s-]/g, '')}`);

/**
 * Hoja `callgate` generalizada (fase 9): «Llamando a portería…» o «Llamando a administración…» por
 * intercomunicador, con tono de llamada en bucle hasta colgar o cerrar la hoja. Si hay teléfono, «Llamar»
 * abre el marcador. Bomberos, policía y ambulancia no pasan por aquí: marcan directo con `dial`.
 */
export function CallSheet({ label, phone }: { label: string; phone?: string | null; kind?: 'PORTERIA' | EmergencyKind }) {
  const t = useTheme();
  const { closeSheet } = useSheet();
  const player = useAudioPlayer(RING);
  useEffect(() => {
    let alive = true;
    void setAudioModeAsync({ playsInSilentMode: true })
      .catch(() => undefined)
      .then(() => {
        if (!alive) return;
        player.loop = true;
        player.play();
      });
    return () => {
      alive = false;
      try {
        player.pause();
      } catch {
        // el reproductor ya se liberó al cerrar la hoja
      }
    };
  }, [player]);
  const hang = () => {
    player.pause();
    closeSheet();
  };
  return (
    <View>
      <View style={{ alignItems: 'center' }}>
        <View style={{ marginVertical: 10, width: 66, height: 66, borderRadius: 33, backgroundColor: tint(t.green, 16), alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="phone" size={30} color={t.green} />
        </View>
        <SheetTitle center>{`Llamando a ${label}…`}</SheetTitle>
        <Mute center>{phone ? `Intercomunicador IP · ${phone}` : 'Llamada simulada por intercomunicador IP'}</Mute>
      </View>
      {!!phone && (
        <View style={{ marginTop: 14 }}>
          <Button
            block
            icon="phone"
            title="Llamar"
            onPress={() => {
              player.pause();
              void dial(phone);
            }}
          />
        </View>
      )}
      <View style={{ marginTop: phone ? 8 : 14 }}>
        <Button block variant="soft" title="Colgar" onPress={hang} />
      </View>
    </View>
  );
}

/** Portería 24 horas (prototipo `callgate`). */
export function CallGateSheet({ phone }: { phone?: string | null }) {
  return <CallSheet kind="PORTERIA" label="portería" phone={phone} />;
}

const INC_TYPES = ['Persona sospechosa', 'Auto mal estacionado', 'Daño en área común', 'Ruido', 'Otro'] as const;

/** Hoja `incident`: «Reportar a seguridad» → portería y administración. */
export function IncidentSheet({ cameraKey }: { cameraKey?: string }) {
  const { closeSheet } = useSheet();
  const toast = useToast();
  const [type, setType] = useState<(typeof INC_TYPES)[number]>('Persona sospechosa');
  const [detail, setDetail] = useState('');
  const send = useMutation({
    mutationFn: () => api.security.report({ type, detail: detail.trim() || undefined, cameraKey }),
    onSuccess: () => {
      closeSheet();
      toast(cameraKey ? 'Tu reporte llegó a portería con la imagen de la cámara.' : 'Tu reporte llegó a portería.', 'alert');
    },
  });
  return (
    <View>
      <SheetTitle>Reportar a seguridad</SheetTitle>
      <View style={{ gap: 12, marginTop: 10 }}>
        <Pick label="Tipo" value={type} options={INC_TYPES} onChange={setType} />
        <Field label="Detalle" value={detail} onChangeText={setDetail} multiline style={{ minHeight: 84, textAlignVertical: 'top' }} />
        {send.error ? <ErrorText error={send.error} /> : null}
        <Button block title="Enviar a portería" loading={send.isPending} onPress={() => send.mutate()} />
      </View>
    </View>
  );
}

/** Reloj en vivo de las cámaras (`data-live="ts"`). */
export function useClock() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const m = laPaz(new Date(now)).minutes;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}:${String(new Date(now).getSeconds()).padStart(2, '0')}`;
}

/** Etiqueta «En vivo» (`.live`). */
export function Live() {
  return (
    <View style={{ position: 'absolute', top: 9, left: 9, backgroundColor: '#c03a22', borderRadius: 7, paddingHorizontal: 8, paddingVertical: 2, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: '#fff' }} />
      <Text style={[body(11, 700), { color: '#fff' }]}>En vivo</Text>
    </View>
  );
}

