import { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  formatBs,
  LABELS,
  whToKwh,
  type ChargeBilling,
  type Connector,
  type VehicleKind,
} from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { useTheme } from '../../src/theme';
import { Badge, Button, Card, Chip, ErrorText, fmtDate, fmtTime, H2, Loading, P, ProgressBar, Row, Screen } from '../../src/ui';

type Mode = 'now' | 'reserve';

function nextSlots() {
  // Próximas franjas de 30 min durante 2 días.
  const out: Date[] = [];
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  for (let i = 0; i < 96; i++) out.push(new Date(d.getTime() + i * 30 * 60_000));
  return out;
}

export default function Charge() {
  const t = useTheme();
  const qc = useQueryClient();
  const { unitId } = useAuth();
  const chargers = useQuery({ queryKey: ['chargers'], queryFn: api.smartcharge.chargers, refetchInterval: 20_000 });
  const sessions = useQuery({ queryKey: ['sessions', 'active'], queryFn: () => api.smartcharge.sessions({ mine: true, active: true }), refetchInterval: 10_000 });
  const wallet = useQuery({ queryKey: ['wallet', unitId], queryFn: () => api.smartcharge.wallet(unitId ?? undefined) });
  const packs = useQuery({ queryKey: ['packs'], queryFn: api.smartcharge.packs });
  const reservations = useQuery({ queryKey: ['ev-reservations'], queryFn: () => api.smartcharge.reservations({ mine: true }) });

  const [mode, setMode] = useState<Mode>('now');
  const [connector, setConnector] = useState<(Connector & { chargerName: string }) | null>(null);
  const [vehicle, setVehicle] = useState<VehicleKind>('AUTO');
  const [soc, setSoc] = useState(30);
  const [target, setTarget] = useState<80 | 100>(80);
  const [billing, setBilling] = useState<ChargeBilling>('WALLET');
  const [slot, setSlot] = useState<Date | null>(null);
  const [day, setDay] = useState(0);

  const active = sessions.data?.[0];
  const invalidate = () => ['sessions', 'chargers', 'wallet', 'ev-reservations', 'statement'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const estimate = useQuery({
    queryKey: ['estimate', connector?.id, vehicle, soc, target],
    queryFn: () => api.smartcharge.estimate({ connectorId: connector!.id, vehicleKind: vehicle, currentSoc: soc, targetSoc: target }),
    enabled: !!connector,
  });

  useEffect(() => {
    if (wallet.data && wallet.data.balanceWh <= 0 && billing === 'WALLET') setBilling('EXPENSAS');
  }, [wallet.data, billing]);

  const start = useMutation({
    mutationFn: () => api.smartcharge.start({ connectorId: connector!.id, targetSoc: target, billing, vehicleKind: vehicle }),
    onSuccess: () => {
      setConnector(null);
      invalidate();
      Alert.alert('Conectá tu vehículo', 'El cargador está listo. La carga inicia apenas conectes el cable.');
    },
  });
  const stop = useMutation({ mutationFn: (id: string) => api.smartcharge.stop(id), onSuccess: invalidate });
  const reserve = useMutation({
    mutationFn: () =>
      api.smartcharge.reserve({
        connectorId: connector!.id,
        startsAt: slot!.toISOString(),
        durationMinutes: Math.max(30, Math.ceil((estimate.data?.minutes ?? 60) / 30) * 30),
        targetSoc: target,
        vehicleKind: vehicle,
      }),
    onSuccess: () => {
      setConnector(null);
      setSlot(null);
      invalidate();
    },
  });
  const cancelRes = useMutation({ mutationFn: (id: string) => api.smartcharge.cancelReservation(id), onSuccess: invalidate });
  const buy = useMutation({ mutationFn: (id: string) => api.smartcharge.buyPack(id), onSuccess: invalidate });

  const slots = useMemo(() => {
    const all = nextSlots();
    const ref = new Date();
    ref.setDate(ref.getDate() + day);
    return all.filter((s) => s.toDateString() === ref.toDateString()).slice(0, 24);
  }, [day]);

  if (!chargers.data) return <Screen title="Cargar"><Loading /></Screen>;

  return (
    <Screen title="⚡ Cargar" subtitle="SMART CHARGE" onRefresh={invalidate} refreshing={chargers.isFetching}>
      {active && (
        <Card tone="accent">
          <Row gap={10}>
            <H2>Carga {active.status === 'PENDING' ? 'esperando conexión' : 'en curso'}</H2>
            <Badge tone={active.status === 'ACTIVE' ? 'info' : 'warn'} label={active.status === 'ACTIVE' ? 'Cargando' : 'Conectá el cable'} />
          </Row>
          <P>{active.chargerName} · conector {active.connectorNumber}</P>
          {active.soc !== null && (
            <>
              <ProgressBar value={active.soc} />
              <P muted>Batería {active.soc} % · objetivo {active.targetSoc} %</P>
            </>
          )}
          <Row gap={16}>
            <P bold size={22}>{whToKwh(active.energyWh, 1)} kWh</P>
            <P bold size={22}>{formatBs(active.costCents)}</P>
            {active.powerW ? <P muted>{(active.powerW / 1000).toFixed(1)} kW</P> : null}
          </Row>
          <Button variant="danger" title={active.status === 'PENDING' ? 'Cancelar' : 'Detener carga'} onPress={() => stop.mutate(active.id)} loading={stop.isPending} />
          <ErrorText error={stop.error} />
        </Card>
      )}

      <Card tone="primary">
        <Row gap={10}>
          <P muted>Tu bolsa de energía</P>
        </Row>
        <P bold size={26}>{whToKwh(wallet.data?.balanceWh ?? 0, 1)} kWh</P>
      </Card>

      {!active && (
        <>
          <Row gap={8}>
            <Chip label="Cargar ahora" active={mode === 'now'} onPress={() => setMode('now')} />
            <Chip label="Reservar" active={mode === 'reserve'} onPress={() => setMode('reserve')} />
          </Row>

          <H2>1. Elegí el cargador</H2>
          {chargers.data.map((c) => (
            <Card key={c.id}>
              <Row gap={10}>
                <P bold>{c.name}</P>
                {c.status === 'OFFLINE' && <Badge tone="err" label="Sin conexión" />}
              </Row>
              <P muted>{c.location ?? ''}</P>
              <Row gap={8} wrap>
                {c.connectors.map((k) => {
                  const free = k.status === 'AVAILABLE' || k.status === 'PREPARING';
                  const selectable = mode === 'reserve' ? c.status !== 'OFFLINE' : free && c.status !== 'OFFLINE';
                  const selected = connector?.id === k.id;
                  return (
                    <Pressable
                      key={k.id}
                      disabled={!selectable}
                      onPress={() => setConnector({ ...k, chargerName: c.name })}
                      style={{ padding: 12, borderRadius: 14, borderWidth: 2, borderColor: selected ? t.primary : t.border, backgroundColor: selected ? t.primarySoft : t.card, opacity: selectable ? 1 : 0.5, minWidth: 130, gap: 4 }}
                    >
                      <Text style={{ color: t.text, fontWeight: '800' }}>#{k.connectorNumber} · {k.type}</Text>
                      <Text style={{ color: t.textMuted, fontSize: 12 }}>{k.maxPowerKw} kW{k.parkingSpot ? ` · ${k.parkingSpot}` : ''}</Text>
                      <Badge tone={free ? 'ok' : k.status === 'FAULTED' ? 'err' : 'warn'} label={LABELS.connectorStatus[k.status]} />
                    </Pressable>
                  );
                })}
              </Row>
            </Card>
          ))}

          {connector && (
            <Card>
              <H2>2. Tu vehículo</H2>
              <Row gap={8}>
                <Chip label="🚗 Auto" active={vehicle === 'AUTO'} onPress={() => setVehicle('AUTO')} />
                <Chip label="🛵 Moto" active={vehicle === 'MOTO'} onPress={() => setVehicle('MOTO')} />
              </Row>
              <P muted>Batería actual: {soc} %</P>
              <Row gap={8}>
                <Button small variant="secondary" title="−10" onPress={() => setSoc(Math.max(0, soc - 10))} />
                <View style={{ flex: 1 }}><ProgressBar value={soc} /></View>
                <Button small variant="secondary" title="+10" onPress={() => setSoc(Math.min(90, soc + 10))} />
              </Row>
              <P muted>Cargar hasta</P>
              <Row gap={8}>
                <Chip label="80 % (recomendado)" active={target === 80} onPress={() => setTarget(80)} />
                <Chip label="100 %" active={target === 100} onPress={() => setTarget(100)} />
              </Row>

              {estimate.data && (
                <Card tone="accent">
                  <P muted>Estimación ({estimate.data.tariffName}, {formatBs(estimate.data.centsPerKwh)}/kWh)</P>
                  <Row gap={16}>
                    <P bold>{whToKwh(estimate.data.energyWh, 1)} kWh</P>
                    <P bold>{Math.floor(estimate.data.minutes / 60)} h {estimate.data.minutes % 60} min</P>
                    <P bold>{formatBs(estimate.data.costCents)}</P>
                  </Row>
                  <P muted size={12}>Valores aproximados: dependen del vehículo y la temperatura.</P>
                </Card>
              )}

              <H2>3. ¿Cómo pagás?</H2>
              <Row gap={8} wrap>
                <Chip label={`Bolsa (${whToKwh(wallet.data?.balanceWh ?? 0, 0)} kWh)`} active={billing === 'WALLET'} onPress={() => setBilling('WALLET')} />
                <Chip label="Con mis expensas" active={billing === 'EXPENSAS'} onPress={() => setBilling('EXPENSAS')} />
                <Chip label="QR al terminar" active={billing === 'QR_AL_TERMINAR'} onPress={() => setBilling('QR_AL_TERMINAR')} />
              </Row>

              {mode === 'now' ? (
                <>
                  <ErrorText error={start.error} />
                  <Button variant="accent" title="⚡ Iniciar carga" onPress={() => start.mutate()} loading={start.isPending} />
                </>
              ) : (
                <>
                  <H2>4. Día y hora</H2>
                  <Row gap={8}>
                    {['Hoy', 'Mañana'].map((l, i) => <Chip key={l} label={l} active={day === i} onPress={() => { setDay(i); setSlot(null); }} />)}
                  </Row>
                  <Row gap={6} wrap>
                    {slots.map((s) => (
                      <Chip key={s.toISOString()} label={fmtTime(s.toISOString())} active={slot?.getTime() === s.getTime()} onPress={() => setSlot(s)} />
                    ))}
                  </Row>
                  <ErrorText error={reserve.error} />
                  <Button title="Reservar cargador" onPress={() => reserve.mutate()} disabled={!slot} loading={reserve.isPending} />
                </>
              )}
            </Card>
          )}
        </>
      )}

      {!!reservations.data?.filter((r) => r.status === 'BOOKED').length && (
        <>
          <H2>Mis reservas</H2>
          {reservations.data.filter((r) => r.status === 'BOOKED').map((r) => (
            <Card key={r.id}>
              <P bold>{r.chargerName} · conector {r.connectorNumber}</P>
              <P muted>{fmtDate(r.startsAt)} · {fmtTime(r.startsAt)} – {fmtTime(r.endsAt)} · hasta {r.targetSoc} %</P>
              <P muted size={12}>Tenés 15 minutos de tolerancia desde el inicio.</P>
              <Button small variant="secondary" title="Cancelar reserva" onPress={() => cancelRes.mutate(r.id)} />
            </Card>
          ))}
        </>
      )}

      <H2>Packs prepagados</H2>
      <ErrorText error={buy.error} />
      {packs.data?.map((p) => (
        <Card key={p.id}>
          <Row gap={10}>
            <P bold>{p.name}</P>
            {p.validStartHour !== null && <Badge tone="warn" label={`${p.validStartHour}–${p.validEndHour} h`} />}
          </Row>
          <P muted>{p.description}</P>
          <Row gap={16}>
            <P bold>{whToKwh(p.energyWh, 0)} kWh</P>
            <P bold>{formatBs(p.priceCents)}</P>
          </Row>
          <Button
            small
            variant="secondary"
            title="Comprar (se suma a tus expensas)"
            loading={buy.isPending && buy.variables === p.id}
            onPress={() =>
              Alert.alert(p.name, `Se cargará ${formatBs(p.priceCents)} a tu cuenta y se acreditarán ${whToKwh(p.energyWh, 0)} kWh.`, [
                { text: 'Cancelar', style: 'cancel' },
                { text: 'Comprar', onPress: () => buy.mutate(p.id) },
              ])
            }
          />
        </Card>
      ))}
    </Screen>
  );
}
