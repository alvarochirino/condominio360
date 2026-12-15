import { useState } from 'react';
import { Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { ChargeSession, ChargerReservation, VehicleKind } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { chargerKw, eta, PAY_LABEL, sessionKw, sessionSoc, vehicleOf } from '../../src/ev';
import { bs, dateLaPaz, dayName, dur, fmt, kwh, timeLaPaz } from '../../src/format';
import { Big, Box, Duo, Ico, Item, Mute, Page, Pill, QrBox, Ring, Sec, Sum, Toggle } from '../../src/kit';
import { useSheet } from '../../src/pay';
import { body, heading, tint, useTheme } from '../../src/theme';
import { Button, ErrorText, Loading, useToast } from '../../src/ui';

const invalidateAll = (qc: ReturnType<typeof useQueryClient>) => ['sessions', 'chargers', 'wallet', 'ev-reservations', 'statement'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

/** `sesBig()`: anillo grande, resumen, avisos y botones de la sesión en curso. */
function SesBig({ s }: { s: ChargeSession }) {
  const qc = useQueryClient();
  const toast = useToast();
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: api.smartcharge.vehicles });
  const chargers = useQuery({ queryKey: ['chargers'], queryFn: api.smartcharge.chargers });
  const v = vehicleOf(s.vehicleKind, vehicles.data);
  const chKw = chargerKw(chargers.data?.find((c) => c.name === s.chargerName));
  const bat = s.batteryKwh ?? v.batteryKwh;
  const soc = sessionSoc(s, bat);
  const kw = sessionKw(s, v.maxKw, chKw, soc);
  const e80 = eta(bat, v.maxKw, chKw, soc, 0.8);
  const e100 = eta(bat, v.maxKw, chKw, Math.max(soc, 0.8), 1);
  const update = useMutation({
    mutationFn: (b: { targetSoc?: number; notify80?: boolean; notifyEnd?: boolean }) => api.smartcharge.updateSession(s.id, b),
    onSuccess: (r, b) => {
      qc.setQueryData<ChargeSession[]>(['sessions', 'active'], (old) => old?.map((x) => (x.id === r.id ? r : x)));
      if (b.targetSoc !== undefined) toast(b.targetSoc === 100 ? 'Seguimos hasta el 100 %.' : 'Paramos en 80 %.', 'bolt');
    },
  });
  const stop = useMutation({ mutationFn: () => api.smartcharge.stop(s.id), onSuccess: () => invalidateAll(qc) });
  const since = timeLaPaz(s.startedAt ?? s.createdAt);
  const dt = { color: '#cfe9df' };
  return (
    <View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Text style={[heading(16, 700), { color: '#fff', flex: 1 }]}>{`${s.vehicleKind === 'MOTO' ? 'Moto' : 'Auto'} cargando · ${s.chargerName ?? ''}`}</Text>
        <Pill label={`desde ${since}`} bg="#ffffff22" color="#fff" />
      </View>
      <View style={{ alignSelf: 'center', marginTop: 8 }}>
        <Ring p={soc} size={200} stroke={14} color="#36d4e7">
          <Text style={[heading(44, 800, -0.03), { color: '#fff', lineHeight: 44 }]}>{Math.round(soc * 100)}%</Text>
          <Text style={[body(13), { color: '#fff', opacity: 0.9 }]}>{`${fmt(kw, 1)} kW ahora`}</Text>
        </Ring>
      </View>
      <Sum
        style={{ marginTop: 8 }}
        color="#fff"
        dtColor={dt.color}
        rows={[
          { dt: 'Energía cargada', dd: `${kwh(s.energyWh)} kWh` },
          { dt: 'Costo hasta ahora', dd: bs(s.costCents) },
          { dt: 'Al 80 % (lo más rápido)', dd: soc >= 0.8 ? 'listo' : 'en ' + dur(e80.minutes) },
          { dt: 'Del 80 % al 100 %', dd: `${dur(e100.minutes)} más` },
          { dt: 'Pago', dd: PAY_LABEL[s.billing] },
          { dt: 'Se detiene en', dd: `${s.targetSoc} %` },
        ]}
      />
      <View style={{ gap: 10, marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[body(14), { color: '#fff' }]}>Avisarme al llegar al 80 %</Text>
          <Toggle on={s.notify80} label="Avisar al 80 %" onPress={() => update.mutate({ notify80: !s.notify80 })} />
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={[body(14), { color: '#fff' }]}>Avisarme cuando termine</Text>
          <Toggle on={s.notifyEnd} label="Avisar al terminar" onPress={() => update.mutate({ notifyEnd: !s.notifyEnd })} />
        </View>
      </View>
      <ErrorText error={update.error ?? stop.error} />
      <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
        <View style={{ flex: 1 }}>
          <Button block bg="#ffffff22" color="#fff" title={s.targetSoc < 100 ? 'Seguir hasta 100 %' : 'Parar en 80 %'} onPress={() => update.mutate({ targetSoc: s.targetSoc < 100 ? 100 : 80 })} />
        </View>
        <View style={{ flex: 1 }}>
          <Button block bg="#fff" color="#0e3626" title="Terminar" loading={stop.isPending} onPress={() => stop.mutate()} />
        </View>
      </View>
    </View>
  );
}

/** Hoja `cresv`: detalle de una reserva de carga con su código y «Cancelar reserva». */
function ReservationSheet({ r, onClose }: { r: ChargerReservation; onClose: () => void }) {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: api.smartcharge.vehicles });
  const cancel = useMutation({
    mutationFn: () => api.smartcharge.cancelReservation(r.id),
    onSuccess: () => {
      onClose();
      invalidateAll(qc);
      toast('Reserva cancelada. El cargador quedó libre.', 'check');
    },
  });
  const d = dateLaPaz(r.startsAt);
  return (
    <View>
      <Text style={[heading(19), { color: t.ink, marginBottom: 4 }]}>Reserva de carga</Text>
      <Mute>{`${dayName(d)} ${timeLaPaz(r.startsAt)} · ${r.chargerName ?? ''} · ${vehicleOf(r.vehicleKind, vehicles.data).name}`}</Mute>
      <Box style={{ marginHorizontal: 0, marginVertical: 12 }}>
        <Sum
          rows={[
            { dt: 'Hasta', dd: `${r.targetSoc} %` },
            ...(r.estimatedWh !== null ? [{ dt: 'Energía estimada', dd: `${kwh(r.estimatedWh)} kWh` }] : []),
            ...(r.estimatedMinutes !== null ? [{ dt: 'Tiempo', dd: dur(r.estimatedMinutes) }] : []),
            { dt: 'Pago', dd: PAY_LABEL[r.billing] },
          ]}
        />
      </Box>
      <QrBox value={`CH${r.id}`} />
      <Mute center>Escaneá este código en el cargador al llegar.</Mute>
      <ErrorText error={cancel.error} />
      <View style={{ marginTop: 8 }}>
        <Button variant="danger" block title="Cancelar reserva" loading={cancel.isPending} onPress={() => cancel.mutate()} />
      </View>
    </View>
  );
}

/** `P.cargar`: «Cargá tu vehículo». */
export default function Charge() {
  const t = useTheme();
  const router = useRouter();
  const toast = useToast();
  const { unitId } = useAuth();
  const { sheet, closeSheet } = useSheet();
  const [veh, setVeh] = useState<VehicleKind>('AUTO');
  const sessions = useQuery({ queryKey: ['sessions', 'active'], queryFn: () => api.smartcharge.sessions({ mine: true, active: true }), refetchInterval: 10_000 });
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: api.smartcharge.vehicles });
  const wallet = useQuery({ queryKey: ['wallet', unitId], queryFn: () => api.smartcharge.wallet(unitId ?? undefined) });
  const tariff = useQuery({ queryKey: ['tariff'], queryFn: api.smartcharge.tariff });
  const reservations = useQuery({ queryKey: ['ev-reservations'], queryFn: () => api.smartcharge.reservations({ mine: true }) });

  if (!sessions.data) return <Page><Big title="Cargá tu vehículo" /><Loading /></Page>;
  const s = sessions.data[0];
  const v = vehicleOf(veh, vehicles.data);
  const mine = (reservations.data ?? []).filter((r) => r.status === 'BOOKED');
  const nuevo = (mode: 'now' | 'res') => {
    if (mode === 'now' && s && s.vehicleKind === veh) return toast(`Tu ${veh === 'AUTO' ? 'auto' : 'moto'} ya está cargando.`, 'bolt');
    router.push({ pathname: '/(resident)/creserve', params: { mode, veh } });
  };

  return (
    <Page>
      <Big title="Cargá tu vehículo" sub="Auto o moto, en tu garaje o en el parqueo común" />
      {s && (
        <View style={{ marginHorizontal: 16, borderRadius: 22, overflow: 'hidden' }}>
          <LinearGradient colors={['#0e3626', '#0b4f57']} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }} style={{ padding: 16 }}>
            <SesBig s={s} />
          </LinearGradient>
        </View>
      )}
      <View style={{ paddingHorizontal: 18, marginTop: 14 }}>
        <Duo
          value={veh}
          onChange={setVeh}
          options={[
            { key: 'AUTO', label: 'Auto', icon: 'car' },
            { key: 'MOTO', label: 'Moto', icon: 'moto' },
          ]}
        />
      </View>
      <Box style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <View style={{ flex: 1 }}>
            <Text style={[body(15, 700), { color: t.ink }]}>{v.name}</Text>
            <Mute>{`${v.plate} · batería ${fmt(v.batteryKwh, 1)} kWh · carga hasta ${fmt(v.maxKw, 1)} kW`}</Mute>
          </View>
          <Ico icon={veh === 'AUTO' ? 'car' : 'moto'} color={t.cyan} />
        </View>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 12 }}>
          <View style={{ flex: 1 }}>
            <Button variant="cy" block icon="bolt" title="Cargar ahora" onPress={() => nuevo('now')} />
          </View>
          <View style={{ flex: 1 }}>
            <Button variant="soft" block icon="cal" title="Reservar" onPress={() => nuevo('res')} />
          </View>
        </View>
      </Box>
      <Box style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <View>
          <Mute>Tu bolsa prepagada</Mute>
          <Text style={[heading(22, 800), { color: t.ink }]}>{`${fmt((wallet.data?.balanceWh ?? 0) / 1000, 1)} kWh`}</Text>
          <Mute>{`Precio normal Bs ${fmt((tariff.data?.centsPerKwh ?? 0) / 100)}/kWh`}</Mute>
        </View>
        <Button small icon="gift" title="Promos" onPress={() => router.push('/(resident)/packs')} />
      </Box>

      <Sec title="Tus reservas de carga" />
      <View style={{ gap: 10, marginHorizontal: 16 }}>
        {mine.length === 0 && <Mute>Aún no tenés reservas.</Mute>}
        {mine.map((r) => (
          <Item
            key={r.id}
            lead={<Ico icon={r.vehicleKind === 'MOTO' ? 'moto' : 'car'} color={t.cyan} />}
            title={`${dayName(dateLaPaz(r.startsAt))} ${timeLaPaz(r.startsAt)} · ${r.chargerName ?? ''}`}
            sub={[`Hasta ${r.targetSoc} %`, r.estimatedWh !== null ? `${kwh(r.estimatedWh)} kWh` : null, r.estimatedMinutes !== null ? dur(r.estimatedMinutes) : null, PAY_LABEL[r.billing]].filter(Boolean).join(' · ')}
            end={<Pill label="Reservada" bg={tint(t.cyan, 15)} color={t.cyan} />}
            onPress={() => sheet(<ReservationSheet r={r} onClose={closeSheet} />)}
          />
        ))}
      </View>

      <Box style={{ marginTop: 16 }}>
        <Text style={[body(15, 700), { color: t.ink }]}>¿Por qué al 80 %?</Text>
        <Mute style={{ marginTop: 6 }}>
          Hasta el 80 % la batería acepta casi toda la potencia. Después el vehículo baja la potencia para proteger la batería, y cada punto tarda más. Cargar al 80 % en el día a día es lo más rápido, libera el cargador pa’ tus vecinos y cuida la batería. Dejá el 100 % pa’ los viajes largos.
        </Mute>
      </Box>
    </Page>
  );
}
