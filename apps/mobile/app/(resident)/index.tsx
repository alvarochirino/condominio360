import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, FlatList, Image, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { formatBs, type Announcement } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useTheme } from '../../src/theme';
import { Badge, Button, Card, H2, P, ProgressBar, Row, Screen } from '../../src/ui';

const TYPE_LABEL: Record<Announcement['type'], string> = {
  ALQUILER: 'En alquiler',
  OBRA: 'Obra en curso',
  EVENTO: 'Evento',
  PAGO: 'Pagos',
  AVISO: 'Aviso',
};

/** Carrusel de publicaciones de la administración: avance automático cada 5 s, se pausa al tocar. */
function Carousel({ items }: { items: Announcement[] }) {
  const t = useTheme();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const cardWidth = width - 36;
  const ref = useRef<FlatList<Announcement>>(null);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const interest = useMutation({ mutationFn: (id: string) => api.announcements.interest(id) });

  useEffect(() => {
    let reduce = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((v) => (reduce = v));
    if (paused || items.length < 2) return;
    const id = setInterval(() => {
      if (reduce) return;
      const next = (index + 1) % items.length;
      ref.current?.scrollToIndex({ index: next, animated: true });
      setIndex(next);
    }, 5000);
    return () => clearInterval(id);
  }, [index, paused, items.length]);

  const act = (a: Announcement) => {
    switch (a.ctaAction) {
      case 'pay':
        return router.push('/(resident)/payments');
      case 'reserve':
        return router.push('/(resident)/reservations');
      case 'interest':
        return interest.mutate(a.id);
      default:
        return undefined;
    }
  };

  return (
    <View style={{ gap: 8 }}>
      <FlatList
        ref={ref}
        data={items}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(a) => a.id}
        onScrollBeginDrag={() => setPaused(true)}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / cardWidth))}
        getItemLayout={(_, i) => ({ length: cardWidth, offset: cardWidth * i, index: i })}
        renderItem={({ item: a }) => (
          <View style={{ width: cardWidth, borderRadius: 20, overflow: 'hidden', backgroundColor: t.primary }}>
            {a.imageUrl ? <Image source={{ uri: a.imageUrl }} style={{ width: '100%', height: 150 }} /> : <View style={{ height: 70, backgroundColor: t.wood, opacity: 0.35 }} />}
            <View style={{ padding: 16, gap: 8 }}>
              <Text style={{ color: t.accent, fontWeight: '800', fontSize: 12, letterSpacing: 0.6 }}>{TYPE_LABEL[a.type].toUpperCase()}</Text>
              <Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>{a.title}</Text>
              <Text style={{ color: '#ffffffeb' }} numberOfLines={3}>{a.body}</Text>
              {a.progress !== null && (
                <View style={{ gap: 4 }}>
                  <ProgressBar value={a.progress} />
                  <Text style={{ color: '#ffffffeb', fontSize: 12 }}>Avance {a.progress} %</Text>
                </View>
              )}
              {a.ctaLabel && (
                <View style={{ alignSelf: 'flex-start' }}>
                  <Button small variant="accent" title={interest.isSuccess && interest.variables === a.id ? '¡Avisamos a la administración!' : a.ctaLabel} onPress={() => act(a)} />
                </View>
              )}
            </View>
          </View>
        )}
      />
      <Row gap={6}>
        {items.map((a, i) => (
          <Pressable key={a.id} accessibilityLabel={`Publicación ${i + 1}`} onPress={() => { setPaused(true); setIndex(i); ref.current?.scrollToIndex({ index: i }); }}>
            <View style={{ width: i === index ? 22 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? t.primary : t.border }} />
          </Pressable>
        ))}
      </Row>
    </View>
  );
}

export default function Home() {
  const { me, membership, unitId, hasModule } = useAuth();
  const router = useRouter();
  const t = useTheme();
  const news = useQuery({ queryKey: ['announcements'], queryFn: () => api.announcements.list() });
  const statement = useQuery({ queryKey: ['statement', unitId], queryFn: () => api.finance.statement(unitId!), enabled: !!unitId });
  const sessions = useQuery({ queryKey: ['sessions', 'active'], queryFn: () => api.smartcharge.sessions({ mine: true, active: true }), enabled: hasModule('SMART_CHARGE') });
  const firstName = me?.fullName.split(' ')[0] ?? '';
  const active = sessions.data?.[0];

  return (
    <Screen
      title={`¡Hola, ${firstName}!`}
      subtitle={`${membership?.condominiumName ?? ''} · ${membership?.units.map((u) => u.code).join(', ') ?? ''}`}
      onRefresh={() => { void news.refetch(); void statement.refetch(); void sessions.refetch(); }}
      refreshing={news.isFetching}
    >
      {!!news.data?.length && <Carousel items={news.data} />}

      {statement.data && (
        <Card tone={statement.data.balanceCents > 0 ? 'accent' : 'primary'}>
          <P muted>Saldo de tu unidad</P>
          <Text style={{ fontSize: 30, fontWeight: '900', color: t.text }}>{formatBs(Math.max(0, statement.data.balanceCents))}</Text>
          {statement.data.balanceCents <= 0 ? <Badge tone="ok" label="Estás al día 🙌" /> : <Badge tone={statement.data.overdueCents > 0 ? 'err' : 'warn'} label={statement.data.overdueCents > 0 ? `Vencido ${formatBs(statement.data.overdueCents)}` : 'Pendiente de pago'} />}
          {statement.data.balanceCents > 0 && <Button title="Pagar ahora" onPress={() => router.push('/(resident)/payments')} />}
        </Card>
      )}

      {active && (
        <Card tone="accent">
          <H2>⚡ Tu carga en curso</H2>
          <P>{active.chargerName} · conector {active.connectorNumber}</P>
          {active.soc !== null && <ProgressBar value={active.soc} />}
          <P bold>{(active.energyWh / 1000).toFixed(1)} kWh · {formatBs(active.costCents)}</P>
          <Button small variant="secondary" title="Ver carga" onPress={() => router.push('/(resident)/charge')} />
        </Card>
      )}

      <H2>Accesos rápidos</H2>
      <Row gap={10} wrap>
        {[
          ['🚗', 'Visita QR', '/(resident)/visits'],
          ['📦', 'Paquetes', '/(resident)/parcels'],
          ['🛠️', 'Reportar', '/(resident)/maintenance'],
          ['📅', 'Reservar', '/(resident)/reservations'],
        ].map(([icon, label, href]) => (
          <Pressable key={href} onPress={() => router.push(href as never)} style={{ width: '47%', backgroundColor: t.card, borderRadius: 16, borderWidth: 1, borderColor: t.border, padding: 16, gap: 6 }}>
            <Text style={{ fontSize: 26 }}>{icon}</Text>
            <Text style={{ color: t.text, fontWeight: '700' }}>{label}</Text>
          </Pressable>
        ))}
      </Row>
    </Screen>
  );
}
