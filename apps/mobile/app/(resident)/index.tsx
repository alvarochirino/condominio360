import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Image, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SvgXml } from 'react-native-svg';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Announcement } from '@condominio360/shared';
import { api } from '../../src/api';
import { slideArt, sty, SUN_SVG } from '../../src/art';
import { useAuth } from '../../src/auth';
import { chargerKw, eta, sessionKw, sessionSoc, vehicleOf } from '../../src/ev';
import { bs, dateLaPaz, dayNum, dur, fmt, kwh, laPaz, MON, monShort, timeLaPaz } from '../../src/format';
import { Icon, type IconName } from '../../src/Icon';
import { EventSheet, useEvChip } from '../../src/community';
import { Box, CountBadge, DateBox, Ico, IconBtn, Item, Money, Mute, Page, Pill, Ring, Sec } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body, heading, tint, useTheme } from '../../src/theme';
import { Button, useToast } from '../../src/ui';

/** Hoja de detalle de una publicación (obra con avance, evento o aviso) y de alquiler (`slact`). */
function SlideSheet({ a, onClose }: { a: Announcement; onClose: () => void }) {
  const t = useTheme();
  const toast = useToast();
  const interest = useMutation({ mutationFn: () => api.announcements.interest(a.id) });
  const [label, color] = sty(a.type);
  if (a.ctaAction === 'interest') {
    return (
      <View>
        {a.imageUrl && <Image source={{ uri: a.imageUrl }} style={{ width: '100%', height: 180, borderRadius: 16 }} />}
        <Pill label="En alquiler" bg={tint(t.pink, 15)} color={t.pink} style={{ marginTop: 10 }} />
        <Text style={[heading(19), { color: t.ink, marginTop: 10, marginBottom: 4 }]}>{a.title}</Text>
        <Mute>{a.body}</Mute>
        <Box style={{ marginHorizontal: 0, marginVertical: 12 }}>
          {[['Contrato', 'Mínimo 6 meses'], ['Garantía', 'Un mes de alquiler'], ['Pago', 'Junto a tus expensas']].map(([dt, dd]) => (
            <View key={dt} style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 3.5 }}>
              <Text style={[body(14), { color: t.mute }]}>{dt}</Text>
              <Text style={[body(14), { color: t.ink }]}>{dd}</Text>
            </View>
          ))}
        </Box>
        <View style={{ gap: 8 }}>
          <Button
            block
            title="Avisar a la administración que me interesa"
            loading={interest.isPending}
            onPress={() =>
              interest.mutate(undefined, {
                onSuccess: () => {
                  onClose();
                  toast(`La administración recibió tu interés en “${a.title}”. Te contactan ahorita.`, 'check');
                },
              })
            }
          />
          <Button variant="soft" block title="Cerrar" onPress={onClose} />
        </View>
      </View>
    );
  }
  const det = a.details;
  const prog = a.progress;
  return (
    <View>
      <Pill label={label} bg={color} color="#fff" />
      <Text style={[heading(19), { color: t.ink, marginTop: 10, marginBottom: 4 }]}>{a.title}</Text>
      <Mute>{a.body}</Mute>
      {prog !== null && (
        <Box style={{ marginHorizontal: 0, marginVertical: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Text style={[body(15, 700), { color: t.ink }]}>Avance</Text>
            <Text style={[body(15, 700), { color: t.ink }]}>{prog} %</Text>
          </View>
          <View style={{ height: 10, borderRadius: 5, backgroundColor: t.soft, overflow: 'hidden', marginTop: 6 }}>
            <View style={{ width: `${prog}%`, height: '100%', borderRadius: 5, backgroundColor: t.sun }} />
          </View>
          {det.length > 0 && (
            <View style={{ marginTop: 12 }}>
              {det.map((d, i) => (
                <Text key={i} style={[body(14), { color: i / det.length < prog / 100 ? t.ink : t.mute, marginBottom: 4 }]}>{`${i + 1}. ${d}`}</Text>
              ))}
            </View>
          )}
          {a.responsible && <Mute style={{ marginTop: 10 }}>{`Responsable: ${a.responsible}`}</Mute>}
        </Box>
      )}
      <View style={{ marginTop: 8 }}>
        <Button variant="soft" block title="Cerrar" onPress={onClose} />
      </View>
    </View>
  );
}

/** Mes del calendario de la ilustración de expensas: el del vencimiento destacado (`dates[hot]`). */
function calMonth(a: Announcement): string {
  const hot = a.dates.find((d) => d.hot)?.label ?? '';
  const m3 = hot.split(' ')[1]?.slice(0, 3);
  const full = MON.find((m) => m.startsWith(m3 ?? '~'));
  return (full ?? MON[(new Date().getMonth() + 1) % 12]).toUpperCase();
}

/** `carHtml` + `carInit` + `carGo`: carrusel de la portada con avance automático cada 5 s. */
function Carousel({ items }: { items: Announcement[] }) {
  const t = useTheme();
  const router = useRouter();
  const { sheet, closeSheet } = useSheet();
  const { width } = useWindowDimensions();
  const w = width - 32;
  const ref = useRef<ScrollView>(null);
  const [i, setI] = useState(0);
  const touched = useRef(0);
  const reduce = useRef(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduce.current = v));
  }, []);
  const go = useCallback(
    (n: number, smooth: boolean) => {
      const k = ((n % items.length) + items.length) % items.length;
      setI(k);
      ref.current?.scrollTo({ x: k * (w + 12), animated: smooth && !reduce.current });
    },
    [items.length, w],
  );
  useEffect(() => {
    if (items.length < 2) return;
    const id = setInterval(() => {
      if (!reduce.current && Date.now() - touched.current > 8000) go(i + 1, true);
    }, 5000);
    return () => clearInterval(id);
  }, [i, go, items.length]);

  const act = (a: Announcement) => {
    touched.current = Date.now();
    const x = a.ctaAction ?? '';
    if (x === 'pay') return router.push('/(resident)/pagar');
    if (x.startsWith('reserve')) return router.navigate('/(resident)/reservations');
    sheet(<SlideSheet a={a} onClose={closeSheet} />);
  };

  return (
    <View style={{ marginTop: -62, zIndex: 2 }} accessibilityLabel="Novedades de la administración">
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={w + 12}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: 16, gap: 12 }}
        onScrollBeginDrag={() => (touched.current = Date.now())}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / (w + 12)))}
        scrollEventThrottle={64}
      >
        {items.map((a, k) => {
          const [label, color] = sty(a.type);
          return (
            <Pressable
              key={a.id}
              accessibilityRole="button"
              accessibilityLabel={`${k + 1} de ${items.length}: ${a.title}`}
              onPress={() => act(a)}
              style={{ width: w, height: 282, borderRadius: 24, overflow: 'hidden', backgroundColor: '#0e3626', shadowColor: '#0e3626', shadowOpacity: 0.23, shadowRadius: 15, shadowOffset: { width: 0, height: 14 }, elevation: 8 }}
            >
              {a.imageUrl ? (
                <Image source={{ uri: a.imageUrl }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
              ) : (
                <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
                  <SvgXml xml={slideArt(a.art, a.type, calMonth(a))} width="100%" height="100%" />
                </View>
              )}
              <LinearGradient colors={['#00000000', '#00000000', '#000000b8', '#000000e0']} locations={[0, 0.22, 0.68, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
              {!a.imageUrl && (
                <View style={{ position: 'absolute', right: 12, top: 12, backgroundColor: '#00000099', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 }}>
                  <Text style={[body(11, 600), { color: '#fff' }]}>Imagen de ejemplo</Text>
                </View>
              )}
              <View style={{ position: 'absolute', left: 16, right: 16, bottom: 14 }}>
                <Pill label={label} bg={color} color="#fff" />
                <Text style={[heading(21, 800), { color: '#fff', lineHeight: 21 * 1.12, marginTop: 7, marginBottom: 4 }]}>{a.title}</Text>
                <Text style={[body(13), { color: '#fff', opacity: 0.94, lineHeight: 13 * 1.35 }]}>{a.body}</Text>
                {a.dates.length > 0 && (
                  <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
                    {a.dates.map((d, j) => (
                      <View key={j} style={{ flex: 1, backgroundColor: d.hot ? '#fff' : '#ffffff26', borderRadius: 12, paddingVertical: 5, paddingHorizontal: 8 }}>
                        <Text style={[heading(14, 800, 0), { color: d.hot ? '#0e3626' : '#fff' }]}>{d.label}</Text>
                        <Text style={[body(11), { color: d.hot ? '#0e3626' : '#fff', lineHeight: 11 * 1.25 }]}>{d.text}</Text>
                      </View>
                    ))}
                  </View>
                )}
                {a.progress !== null && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
                    <Text style={[body(12, 700), { color: '#fff' }]}>Avance</Text>
                    <View style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: '#ffffff33', overflow: 'hidden' }}>
                      <View style={{ width: `${a.progress}%`, height: '100%', backgroundColor: '#f5c142', borderRadius: 4 }} />
                    </View>
                    <Text style={[body(12, 700), { color: '#fff' }]}>{a.progress} %</Text>
                  </View>
                )}
                {a.ctaLabel && (
                  <View style={{ alignSelf: 'flex-start', marginTop: 10, backgroundColor: '#fff', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 }}>
                    <Text style={[body(13, 700), { color: '#0e3626' }]}>{a.ctaLabel}</Text>
                  </View>
                )}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 10, marginHorizontal: 16 }}>
        <IconBtn icon="back" label="Anterior" size={38} iconSize={18} onPress={() => { touched.current = Date.now(); go(i - 1, true); }} />
        <View style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }} accessibilityRole="tablist">
          {items.map((a, k) => (
            <Pressable key={a.id} accessibilityRole="tab" accessibilityLabel={`Ir a ${a.title}`} accessibilityState={{ selected: k === i }} onPress={() => { touched.current = Date.now(); go(k, true); }} style={{ width: 22, height: 22, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: k === i ? 20 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? t.green : t.line }} />
            </Pressable>
          ))}
        </View>
        <IconBtn icon="back" label="Siguiente" size={38} iconSize={18} flip onPress={() => { touched.current = Date.now(); go(i + 1, true); }} />
      </View>
    </View>
  );
}

type Upcoming = { key: string; date: string; title: string; sub: string; chip?: [string, string, string]; onPress: () => void };

export default function Home() {
  const t = useTheme();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { me, membership, unitId, hasModule } = useAuth();
  const { sheet, closeSheet } = useSheet();
  const ev = hasModule('SMART_CHARGE');
  const news = useQuery({ queryKey: ['announcements'], queryFn: () => api.announcements.list() });
  const statement = useQuery({ queryKey: ['statement', unitId], queryFn: () => api.finance.statement(unitId!), enabled: !!unitId });
  const notes = useQuery({ queryKey: ['notifications'], queryFn: api.notifications.list });
  const parcels = useQuery({ queryKey: ['parcels', 'mine'], queryFn: () => api.parcels.list({ mine: true, status: 'RECEIVED' }), enabled: hasModule('ACCESS') });
  const sessions = useQuery({ queryKey: ['sessions', 'active'], queryFn: () => api.smartcharge.sessions({ mine: true, active: true }), enabled: ev });
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: api.smartcharge.vehicles, enabled: ev });
  const chargers = useQuery({ queryKey: ['chargers'], queryFn: api.smartcharge.chargers, enabled: ev });
  const packs = useQuery({ queryKey: ['packs'], queryFn: api.smartcharge.packs, enabled: ev });
  const tariff = useQuery({ queryKey: ['tariff'], queryFn: api.smartcharge.tariff, enabled: ev });
  const myRes = useQuery({ queryKey: ['reservations', 'mine'], queryFn: () => api.reservations.list({ mine: true }), enabled: hasModule('COMMUNITY') });
  const green = useQuery({ queryKey: ['green'], queryFn: () => api.green.summary(), enabled: hasModule('COMMUNITY') });
  const agenda = useQuery({ queryKey: ['agenda'], queryFn: () => api.agenda.list() });
  const evChip = useEvChip();
  const evRes = useQuery({ queryKey: ['ev-reservations'], queryFn: () => api.smartcharge.reservations({ mine: true }), enabled: ev });

  const first = me?.fullName.split(' ')[0] ?? '';
  const h = Math.floor(laPaz().minutes / 60);
  const unread = notes.data?.filter((n) => !n.readAt).length ?? 0;
  const pendPk = parcels.data?.length ?? 0;
  const b = statement.data?.balanceCents ?? 0;
  const nextExp = statement.data?.charges
    .filter((c) => c.type === 'EXPENSA' && c.amountCents > c.paidCents)
    .sort((x, y) => (x.dueDate < y.dueDate ? -1 : 1))[0];
  const dueText = nextExp ? `La ${nextExp.description.charAt(0).toLowerCase()}${nextExp.description.slice(1)} vence el ${dayNum(dateLaPaz(nextExp.dueDate))} de ${MON[Number(dateLaPaz(nextExp.dueDate).slice(5, 7)) - 1]}` : '';

  // `evMini`: sesión en curso.
  const s = sessions.data?.[0];
  let mini: { soc: number; kw: number; title: string; line2: string; line3: string } | null = null;
  if (s) {
    const v = vehicleOf(s.vehicleKind, vehicles.data);
    const ch = chargers.data?.find((c) => c.name === s.chargerName);
    const soc = sessionSoc(s, v.batteryKwh);
    const kw = sessionKw(s, v.maxKw, chargerKw(ch), soc);
    const e = eta(s.batteryKwh ?? v.batteryKwh, v.maxKw, chargerKw(ch), soc, s.targetSoc / 100);
    mini = {
      soc,
      kw,
      title: s.vehicleKind === 'MOTO' ? 'Tu moto está cargando' : 'Tu auto está cargando',
      line2: `${s.chargerName ?? ''} · ${fmt(kw, 1)} kW · ${kwh(s.energyWh)} kWh`,
      line3: `${soc < s.targetSoc / 100 ? `Llega al ${s.targetSoc} % en ${dur(e.minutes)}` : 'Lista'}${s.notify80 && soc < 0.8 ? ' · aviso al 80 %' : ''}`,
    };
  }

  // «Lo que viene»: mis reservas, mis reservas de carga y avisos/eventos con fecha (las 3 próximas).
  const today = laPaz().date;
  const up: Upcoming[] = [
    ...(myRes.data ?? [])
      .filter((r) => r.status === 'APPROVED' && dateLaPaz(r.startsAt) >= today)
      .map((r) => ({ key: r.id, date: dateLaPaz(r.startsAt), title: r.commonAreaName ?? 'Reserva', sub: `${timeLaPaz(r.startsAt)}–${timeLaPaz(r.endsAt)}`, chip: ['Mi reserva', tint(t.pink, 15), t.pink] as [string, string, string], onPress: () => router.navigate('/(resident)/reservations') })),
    ...(evRes.data ?? [])
      .filter((r) => r.status === 'BOOKED' && dateLaPaz(r.startsAt) >= today)
      .map((r) => ({ key: r.id, date: dateLaPaz(r.startsAt), title: `Carga de ${r.vehicleKind === 'MOTO' ? 'moto' : 'auto'} en ${r.chargerName ?? ''}`, sub: `${timeLaPaz(r.startsAt)} · Hasta ${r.targetSoc} %`, chip: ['Carga', tint(t.cyan, 15), t.cyan] as [string, string, string], onPress: () => router.navigate('/(resident)/charge') })),
    ...(agenda.data ?? [])
      .filter((e) => dateLaPaz(e.startsAt) >= today && (e.going || e.kind === 'AVISO'))
      .map((e) => ({
        key: e.id,
        date: dateLaPaz(e.startsAt),
        title: e.title,
        sub: `${e.timeLabel} · ${e.place}`,
        chip: evChip(e.kind, e.going),
        onPress: () => sheet(<EventSheet e={e} />),
      })),
  ]
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0))
    .slice(0, 3);

  const minPack = packs.data?.length ? Math.min(...packs.data.map((p) => p.priceCents / (p.energyWh / 1000))) : null;
  const tiles: [string, IconName, string, string, () => void, number?][] = [
    ...(hasModule('COMMUNITY') ? [['reservas', 'cake', 'Reservar', '#cf3d84', () => router.navigate('/(resident)/reservations')] as [string, IconName, string, string, () => void]] : []),
    ...(hasModule('ACCESS')
      ? [
          ['camaras', 'cam', 'Cámaras', '#1d5bc9', () => router.push('/(resident)/cameras')] as [string, IconName, string, string, () => void],
          ['paquetes', 'box', 'Paquetes', '#b88300', () => router.push('/(resident)/parcels'), pendPk] as [string, IconName, string, string, () => void, number],
        ]
      : []),
    ['agenda', 'agenda', 'Agenda', '#3b4245', () => router.push('/(resident)/agenda')] as [string, IconName, string, string, () => void],
    ...(hasModule('COMMUNITY')
      ? [
          ['verde', 'leaf', 'Verde', '#18764a', () => router.push('/(resident)/verde')] as [string, IconName, string, string, () => void],
          ['velatacuses', 'kid', 'Velatacuses', '#e07b00', () => router.push('/(resident)/velatacuses')] as [string, IconName, string, string, () => void],
        ]
      : []),
    ...(hasModule('COMMUNITY') ? [['servicios', 'serv', 'Servicios', '#06839a', () => router.push('/(resident)/services')] as [string, IconName, string, string, () => void]] : []),
    ...(hasModule('ACCESS') ? [['visitas', 'visit', 'Visitas', '#5b4fc4', () => router.push('/(resident)/visits')] as [string, IconName, string, string, () => void]] : []),
  ];

  return (
    <Page flush>
      <LinearGradient colors={['#0e3626', '#18764a', '#1f8a5a']} locations={[0, 0.72, 1]} start={{ x: 0.33, y: 0 }} end={{ x: 0.67, y: 1 }} style={{ paddingTop: insets.top + 24, paddingHorizontal: 20, paddingBottom: 78, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', right: -34, top: 18, opacity: 0.13 }}>
          <Icon name="leaf" size={180} color="#fff" strokeWidth={0.9} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[heading(26), { color: '#fff', lineHeight: 26 * 1.1 }]}>{`${h < 12 ? 'Buen día' : h < 19 ? 'Buenas tardes' : 'Buenas noches'}, ${first}`}</Text>
            <Text style={[body(14), { color: '#fff', opacity: 0.92, marginTop: 4 }]}>{`${membership?.condominiumName ?? ''} · Casa ${membership?.units[0]?.code ?? ''}`}</Text>
          </View>
          <IconBtn icon="bell" label="Notificaciones" bg="#ffffff26" color="#fff" badge={unread} onPress={() => router.push('/(resident)/notifications')} />
        </View>
      </LinearGradient>

      {!!news.data?.length && <Carousel items={news.data} />}

      <Box style={{ marginTop: 14 }}>
        <Mute>Tu saldo, pa’ que sepás</Mute>
        <Money>{bs(b)}</Money>
        <Mute>{b > 0 ? dueText : 'Estás al día, ¡qué lindo!'}</Mute>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <View style={{ flex: 1 }}>
            <Button block title="Pagá ahorita" disabled={b <= 0} onPress={() => router.push('/(resident)/pagar')} />
          </View>
          <View style={{ flex: 1 }}>
            <Button block variant="soft" title="Estado de cuenta" onPress={() => router.navigate('/(resident)/payments')} />
          </View>
        </View>
      </Box>

      {tiles.length > 0 && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 18, marginHorizontal: 16, marginBottom: 4, rowGap: 8 }}>
          {tiles.map(([k, icon, label, col, onPress, badge]) => (
            <Pressable key={k} accessibilityRole="button" onPress={onPress} style={{ width: '25%', alignItems: 'center', gap: 6, paddingVertical: 4 }}>
              <View style={{ width: 56, height: 56, borderRadius: 19, backgroundColor: tint(col, 15), alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={icon} size={26} color={col} />
              </View>
              <Text style={[body(12, 600), { color: t.ink, textAlign: 'center', lineHeight: 12 * 1.15 }]}>{label}</Text>
              {!!badge && <CountBadge n={badge} style={{ position: 'absolute', top: 0, right: '18%' }} />}
            </Pressable>
          ))}
        </View>
      )}

      {mini && (
        <Pressable accessibilityRole="button" onPress={() => router.navigate('/(resident)/charge')} style={{ marginTop: 16, marginHorizontal: 16, borderRadius: 24, overflow: 'hidden' }}>
          <LinearGradient colors={['#0e3626', '#0b4f57']} start={{ x: 0, y: 0.2 }} end={{ x: 1, y: 0.8 }} style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Ring p={mini.soc} size={96} stroke={9} color="#36d4e7">
              <Text style={[heading(22, 800, 0), { color: '#eaf7f2' }]}>{Math.round(mini.soc * 100)}%</Text>
            </Ring>
            <View style={{ flex: 1 }}>
              <Text style={[heading(16, 700), { color: '#eaf7f2' }]}>{mini.title}</Text>
              <Text style={[body(13), { color: '#eaf7f2', opacity: 0.9 }]}>{mini.line2}</Text>
              <Text style={[body(13), { color: '#eaf7f2', opacity: 0.9 }]}>{mini.line3}</Text>
            </View>
          </LinearGradient>
        </Pressable>
      )}

      {ev && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/(resident)/packs')} style={{ marginTop: 16, marginHorizontal: 16, borderRadius: 24, overflow: 'hidden' }}>
          <LinearGradient colors={['#0e3626', '#18764a', '#c98f00']} locations={[0, 0.55, 1]} start={{ x: 0, y: 0.3 }} end={{ x: 1.3, y: 0.7 }} style={{ padding: 18 }}>
            <View style={{ position: 'absolute', right: -28, top: -24 }}>
              <SvgXml xml={SUN_SVG} width={150} height={150} />
            </View>
            <Text style={[heading(20), { color: '#fff', lineHeight: 22, maxWidth: '72%' }]}>Cargá al mediodía con el sol del techo</Text>
            <Text style={[body(13), { color: '#fff', opacity: 0.92, marginTop: 6, marginBottom: 12, maxWidth: '70%' }]}>
              {`Packs prepagados desde Bs ${fmt((minPack ?? 130) / 100)} por kWh. Precio normal Bs ${fmt((tariff.data?.centsPerKwh ?? 180) / 100)}.`}
            </Text>
            <View style={{ alignSelf: 'flex-start', backgroundColor: '#fff', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 }}>
              <Text style={[body(13, 700), { color: '#0e3626' }]}>Ver promociones</Text>
            </View>
          </LinearGradient>
        </Pressable>
      )}

      <Sec title="Lo que viene" />
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {up.map((e) => (
          <Item
            key={e.key}
            lead={<DateBox day={dayNum(e.date)} mon={monShort(e.date)} />}
            title={e.title}
            sub={e.sub}
            end={e.chip ? <Pill label={e.chip[0]} bg={e.chip[1]} color={e.chip[2]} /> : undefined}
            onPress={e.onPress}
          />
        ))}
      </View>
      {green.data && (
        <Item
          style={{ marginHorizontal: 16, marginTop: 14 }}
          lead={<Ico icon="leaf" color={t.green} />}
          title={`El condominio captura ${fmt(green.data.captureKgYear / 1000, 1)} t de CO₂ al año`}
          sub={`Con ${green.data.treeCount} árboles. Adoptá uno con tus velatacuses.`}
          end={<Text style={[body(15), { color: t.mute }]}>›</Text>}
          onPress={() => router.push('/(resident)/verde')}
        />
      )}
      <View style={{ height: 24 }} />
    </Page>
  );
}
