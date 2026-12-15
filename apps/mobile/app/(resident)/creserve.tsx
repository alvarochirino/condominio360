import { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { chargeTime, type ChargeBilling, type Charger, type Tariff, type VehicleKind } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { chargerKw, vehicleOf } from '../../src/ev';
import { addD, bs, dayName, dur, fmt, hh, laPaz } from '../../src/format';
import { Box, Duo, H3, Hdr, Mute, Opt, Page, Range, Seg, Sum } from '../../src/kit';
import { body, tint, useTheme } from '../../src/theme';
import { Badge, Button, ErrorText, Loading, useToast } from '../../src/ui';

/** Precio por kWh a una hora del día (minutos), con la franja solar de la tarifa. */
function centsAt(t: Tariff | undefined, minutes: number) {
  if (!t) return 0;
  const h = Math.floor(minutes / 60);
  if (t.solarCentsPerKwh !== null && t.solarStartHour !== null && t.solarEndHour !== null && h >= t.solarStartHour && h < t.solarEndHour) return t.solarCentsPerKwh;
  return t.centsPerKwh;
}

/** Conector libre ahora (o el primero, para reservar). */
function connectorFor(c: Charger, now: boolean) {
  if (!now) return c.connectors[0];
  if (c.status === 'OFFLINE') return undefined;
  return c.connectors.find((k) => k.status === 'AVAILABLE' || k.status === 'PREPARING');
}

const TIMES = Array.from({ length: 36 }, (_, i) => hh(6 * 60 + i * 30)); // 06:00 … 23:30

/** `P.creserve`: «Cargar ahora» o «Reservar carga». */
export default function CReserve() {
  const t = useTheme();
  const qc = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  const params = useLocalSearchParams<{ mode?: string; veh?: string }>();
  const nowMode = params.mode !== 'res';
  const { unitId } = useAuth();
  const chargers = useQuery({ queryKey: ['chargers'], queryFn: api.smartcharge.chargers });
  const vehicles = useQuery({ queryKey: ['vehicles'], queryFn: api.smartcharge.vehicles });
  const wallet = useQuery({ queryKey: ['wallet', unitId], queryFn: () => api.smartcharge.wallet(unitId ?? undefined) });
  const tariff = useQuery({ queryKey: ['tariff'], queryFn: api.smartcharge.tariff });

  const today = laPaz().date;
  const [veh, setVeh] = useState<VehicleKind>(params.veh === 'MOTO' ? 'MOTO' : 'AUTO');
  const [chId, setChId] = useState<string | null>(null);
  const [date, setDate] = useState(today);
  const [time, setTime] = useState<string | null>(null);
  const [target, setTarget] = useState<'80' | '100'>('80');
  const [soc, setSoc] = useState(veh === 'AUTO' ? 30 : 25);
  const [pay, setPay] = useState<ChargeBilling | null>(null);

  // Cargadores visibles: comunes y los privados de la propia unidad (primero).
  const list = useMemo(
    () => (chargers.data ?? []).filter((c) => !c.ownerUnitId || c.ownerUnitId === unitId).sort((a, b) => Number(!!b.ownerUnitId) - Number(!!a.ownerUnitId)),
    [chargers.data, unitId],
  );
  useEffect(() => {
    if (chId || !list.length) return;
    setChId((list.find((c) => connectorFor(c, nowMode)) ?? list[0]).id);
  }, [list, chId, nowMode]);
  const walletKwh = (wallet.data?.balanceWh ?? 0) / 1000;
  useEffect(() => {
    if (pay === null && wallet.data) setPay(walletKwh > 2 ? 'WALLET' : 'EXPENSAS');
  }, [wallet.data, walletKwh, pay]);

  const ch = list.find((c) => c.id === chId);
  const conn = ch ? connectorFor(ch, nowMode) : undefined;
  const booked = useQuery({
    queryKey: ['booked', conn?.id, date],
    queryFn: () => api.smartcharge.booked(conn!.id, date),
    enabled: !nowMode && !!conn,
  });

  const v = vehicleOf(veh, vehicles.data);
  const tgt = Number(target) / 100;
  const e = chargeTime({ batteryKwh: v.batteryKwh, vehicleKw: v.maxKw, chargerKw: chargerKw(ch), fromSoc: soc / 100, toSoc: tgt });
  const startMin = nowMode ? laPaz().minutes : time ? Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) : laPaz().minutes;
  const price = pay === 'WALLET' ? 0 : Math.round(e.kwh * centsAt(tariff.data, startMin));

  const isBooked = (tm: string) => {
    const start = new Date(`${date}T${tm}:00-04:00`).getTime();
    return (booked.data ?? []).some((b) => new Date(b.startsAt).getTime() <= start && start < new Date(b.endsAt).getTime());
  };

  const done = () => ['sessions', 'chargers', 'wallet', 'ev-reservations'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
  const confirm = useMutation({
    mutationFn: async () => {
      if (!conn || !ch || !pay) throw new Error('Elegí un cargador');
      if (nowMode) {
        return api.smartcharge.start({ connectorId: conn.id, targetSoc: Number(target) as 80 | 100, billing: pay, vehicleKind: veh, startSoc: soc, vehicleLabel: v.name, batteryKwh: v.batteryKwh });
      }
      return api.smartcharge.reserve({
        connectorId: conn.id,
        startsAt: new Date(`${date}T${time}:00-04:00`).toISOString(),
        durationMinutes: Math.min(480, Math.max(30, Math.ceil(e.minutes / 30) * 30)),
        targetSoc: Number(target) as 80 | 100,
        vehicleKind: veh,
        billing: pay,
        startSoc: soc,
        batteryKwh: v.batteryKwh,
      });
    },
    onSuccess: () => {
      done();
      toast(nowMode ? `Carga iniciada en ${ch!.name}. Te avisamos al 80 %.` : `Reserva de carga: ${dayName(date)} ${time} en ${ch!.name}. Te avisamos 15 min antes.`, 'bolt');
      router.navigate('/(resident)/charge');
    },
  });

  if (!chargers.data) return <Page><Hdr title={nowMode ? 'Cargar ahora' : 'Reservar carga'} /><Loading /></Page>;
  const nowMin = laPaz().minutes;

  return (
    <Page>
      <Hdr title={nowMode ? 'Cargar ahora' : 'Reservar carga'} />
      <View style={{ paddingHorizontal: 18 }}>
        <Duo
          value={veh}
          onChange={(k) => {
            setVeh(k);
            setTime(null);
          }}
          options={[
            { key: 'AUTO', label: 'Auto', icon: 'car' },
            { key: 'MOTO', label: 'Moto', icon: 'moto' },
          ]}
        />
        <H3>Cargador</H3>
        <View style={{ gap: 12 }}>
          {list.map((c) => {
            const busy = nowMode && !connectorFor(c, true);
            return (
              <Opt
                key={c.id}
                on={chId === c.id}
                disabled={busy}
                onPress={() => {
                  setChId(c.id);
                  setTime(null);
                }}
                title={`${c.name} · ${fmt(chargerKw(c), 1)} kW`}
                sub={`${c.ownerUnitId ? `Tu cargador privado · ${(c.location ?? '').charAt(0).toLowerCase()}${(c.location ?? '').slice(1)}` : (c.location ?? '')}${busy ? ' · ocupado' : ''}`}
                end={c.ownerUnitId ? <Badge tone="ok" label="Privado" /> : <Badge label="Común" />}
              />
            );
          })}
        </View>
      </View>

      {!nowMode && (
        <>
          <H3 style={{ marginHorizontal: 18 }}>¿Cuándo?</H3>
          <Seg
            value={date}
            onChange={(d) => {
              setDate(d);
              setTime(null);
            }}
            options={[0, 1, 2].map((i) => ({ key: addD(today, i), label: dayName(addD(today, i)) }))}
            style={{ paddingHorizontal: 18, paddingBottom: 10 }}
          />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 18 }}>
            {TIMES.map((tm) => {
              const mins = Number(tm.slice(0, 2)) * 60 + Number(tm.slice(3));
              const off = (date === today && mins < nowMin) || isBooked(tm);
              const on = time === tm;
              return (
                <Pressable
                  key={tm}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on, disabled: off }}
                  disabled={off}
                  onPress={() => setTime(tm)}
                  style={{ width: '22.9%', minHeight: 46, borderRadius: 14, borderWidth: 1.5, borderColor: on ? t.green : t.line, backgroundColor: on ? tint(t.green, 10) : t.card, alignItems: 'center', justifyContent: 'center', opacity: off ? 0.4 : 1 }}
                >
                  <Text style={[body(14, 700), { color: on ? t.green : t.ink, textDecorationLine: off ? 'line-through' : 'none', fontVariant: ['tabular-nums'] }]}>{tm}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}

      <View style={{ paddingHorizontal: 18 }}>
        <H3>¿Hasta cuánto?</H3>
        <Duo
          value={target}
          onChange={setTarget}
          options={[
            { key: '80', label: '80 % · más rápido' },
            { key: '100', label: '100 % · viaje largo' },
          ]}
        />
        <View style={{ marginTop: 12, gap: 5 }}>
          <Text style={[body(13, 600), { color: t.mute }]}>
            Batería actual aproximada: <Text style={{ color: t.ink, fontFamily: 'Inter_700Bold' }}>{soc} %</Text>
          </Text>
          <Range value={soc} min={5} max={75} step={5} onChange={setSoc} label="Batería actual aproximada" />
        </View>

        <H3>¿Cómo pagás?</H3>
        <View style={{ gap: 12 }}>
          {(
            [
              ['WALLET', `Bolsa prepagada · te quedan ${fmt(walletKwh, 1)} kWh`],
              ['EXPENSAS', 'Cargar a mi cuenta de expensas'],
              ['QR_AL_TERMINAR', 'QR interoperable al terminar'],
              ['TARJETA_AL_TERMINAR', 'Tarjeta al terminar (proveedor autorizado)'],
            ] as [ChargeBilling, string][]
          ).map(([k, label]) => (
            <Opt key={k} on={pay === k} onPress={() => setPay(k)} title={label} />
          ))}
        </View>
        {pay === 'WALLET' && walletKwh < e.kwh && (
          <View style={{ marginTop: 8, gap: 6 }}>
            <Mute>{`Tu bolsa no alcanza: lo que falte (${fmt(e.kwh - walletKwh, 1)} kWh) se carga a tu cuenta a Bs ${fmt(centsAt(tariff.data, startMin) / 100)}/kWh.`}</Mute>
            <View style={{ alignSelf: 'flex-start' }}>
              <Button small variant="soft" title="Recargar bolsa" onPress={() => router.push('/(resident)/packs')} />
            </View>
          </View>
        )}

        <Box style={{ marginHorizontal: 0, marginTop: 14 }}>
          <Sum
            rows={[
              { dt: 'Energía estimada', dd: `${fmt(e.kwh, 1)} kWh` },
              { dt: 'Tiempo estimado', dd: dur(e.minutes) },
              ...(nowMode ? [] : [{ dt: 'Termina cerca de las', dd: time ? hh(startMin + e.minutes) : '–' }]),
              { dt: 'Avisos', dd: 'al 80 % y al terminar' },
              pay === 'WALLET' ? { dt: 'Se descuenta de tu bolsa', dd: `${fmt(Math.min(e.kwh, walletKwh), 1)} kWh`, tot: true } : { dt: 'Costo estimado', dd: bs(price), tot: true },
            ]}
          />
        </Box>
        <ErrorText error={confirm.error} />
        <View style={{ marginTop: 14 }}>
          <Button
            variant="cy"
            block
            icon={nowMode ? 'bolt' : undefined}
            title={nowMode ? 'Escaneá el QR del cargador y empezá' : time ? 'Confirmar reserva' : 'Elegí una hora'}
            disabled={(!nowMode && !time) || !conn || !pay}
            loading={confirm.isPending}
            onPress={() => confirm.mutate()}
          />
        </View>
        {!nowMode && <Mute center style={{ marginTop: 8 }}>Tu turno se guarda 15 minutos; te avisamos antes.</Mute>}
      </View>
    </Page>
  );
}
