import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EnergyPack } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { bs, fmt } from '../../src/format';
import { Hdr, Money, Mute, Opt, Page } from '../../src/kit';
import { PM, useSheet, type PayMethod } from '../../src/pay';
import { body, heading, useTheme } from '../../src/theme';
import { Badge, Button, ErrorText, Loading, useToast } from '../../src/ui';

const kwhOf = (p: EnergyPack) => p.energyWh / 1000;

/** Hoja `A.buypack`: medio de pago y «Comprar pack» (`A.ppay`). */
function BuyPack({ p }: { p: EnergyPack }) {
  const t = useTheme();
  const qc = useQueryClient();
  const toast = useToast();
  const { unitId } = useAuth();
  const { closeSheet, paySheet, payMethod, setPayMethod } = useSheet();
  const [m, setM] = useState<PayMethod | 'expensa'>(payMethod);
  const buy = useMutation({
    mutationFn: () => api.smartcharge.buyPack(p.id, unitId ?? undefined),
    onSuccess: (w) => {
      ['wallet', 'statement'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      const done = () => toast(`¡Compraste el ${p.name}! Tu bolsa tiene ${fmt(w.balanceWh / 1000, 1)} kWh.`, 'gift');
      if (m === 'expensa') {
        closeSheet();
        done();
      } else {
        setPayMethod(m);
        paySheet(p.priceCents, p.name, done, m);
      }
    },
  });
  const solar = p.validStartHour !== null && p.validEndHour !== null;
  return (
    <View>
      <Text style={[heading(22), { color: t.ink }]}>{p.name}</Text>
      <Mute style={{ marginTop: 4 }}>
        {`${fmt(kwhOf(p), 0)} kWh por ${bs(p.priceCents)} (${fmt(p.priceCents / 100 / kwhOf(p))}/kWh)${solar ? ` · válido de ${String(p.validStartHour).padStart(2, '0')}:00 a ${String(p.validEndHour).padStart(2, '0')}:00` : ''}`}
      </Mute>
      <Text style={[heading(18), { color: t.ink, marginTop: 14, marginBottom: 8 }]}>¿Cómo pagás?</Text>
      <View style={{ gap: 12 }}>
        {PM.map(([k, label]) => (
          <Opt key={k} on={m === k} onPress={() => setM(k)} title={label} />
        ))}
        <Opt on={m === 'expensa'} onPress={() => setM('expensa')} title="Cargar a mi cuenta de expensas" />
      </View>
      <ErrorText error={buy.error} />
      <View style={{ marginTop: 14 }}>
        <Button variant="cy" block title="Comprar pack" loading={buy.isPending} onPress={() => buy.mutate()} />
      </View>
    </View>
  );
}

/** `P.packs`: «Promos de carga». */
export default function Packs() {
  const t = useTheme();
  const { unitId } = useAuth();
  const { sheet } = useSheet();
  const packs = useQuery({ queryKey: ['packs'], queryFn: api.smartcharge.packs });
  const wallet = useQuery({ queryKey: ['wallet', unitId], queryFn: () => api.smartcharge.wallet(unitId ?? undefined) });
  const tariff = useQuery({ queryKey: ['tariff'], queryFn: api.smartcharge.tariff });
  const tar = tariff.data?.centsPerKwh ?? 0;

  return (
    <Page>
      <Hdr title="Promos de carga" />
      <View style={{ paddingHorizontal: 18 }}>
        <LinearGradient colors={['#0e3626', '#18764a']} start={{ x: 0, y: 0.3 }} end={{ x: 1, y: 0.7 }} style={{ borderRadius: 22, padding: 16 }}>
          <Text style={[body(13), { color: '#fff', opacity: 0.9 }]}>Tu bolsa prepagada</Text>
          <Money color="#fff">{`${fmt((wallet.data?.balanceWh ?? 0) / 1000, 1)} kWh`}</Money>
          <Text style={[body(13), { color: '#fff', opacity: 0.9 }]}>Se usa sola cuando elegís “bolsa prepagada” al cargar</Text>
        </LinearGradient>

        <Text style={[heading(18), { color: t.ink, marginTop: 18, marginBottom: 10 }]}>Packs disponibles</Text>
        {!packs.data ? (
          <Loading />
        ) : (
          <View style={{ gap: 10 }}>
            {packs.data
              .filter((p) => p.active)
              .map((p) => {
                const k = kwhOf(p);
                const save = Math.round(k * tar - p.priceCents);
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    onPress={() => sheet(<BuyPack p={p} />)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 20, padding: 14, borderWidth: 1, borderColor: t.line, backgroundColor: t.card }}
                  >
                    {/* `.pack .k`: grid de dos filas iguales, número arriba y «kWh» abajo */}
                    <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: p.color ?? t.green }}>
                      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={[heading(15, 800, 0), { color: '#fff', lineHeight: 15 }]}>{fmt(k, 0)}</Text>
                      </View>
                      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={[body(10, 600), { color: '#fff', opacity: 0.9, lineHeight: 10 }]}>kWh</Text>
                      </View>
                    </View>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={[body(15, 700), { color: t.ink }]}>{p.name}</Text>
                      {!!p.description && <Mute style={{ lineHeight: 22 }}>{p.description}</Mute>}
                      {save > 0 && <View style={{ marginTop: 4 }}><Badge tone="ok" label={`Ahorrás ${bs(save)}`} /></View>}
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[heading(17, 800), { color: t.ink, fontVariant: ['tabular-nums'] }]}>{bs(p.priceCents)}</Text>
                      <Mute>{`${fmt(p.priceCents / 100 / k)}/kWh`}</Mute>
                    </View>
                  </Pressable>
                );
              })}
          </View>
        )}
        <Mute style={{ marginTop: 12 }}>Precios de ejemplo para el prototipo. El Pack Mediodía Solar vale solo de 10:00 a 15:00. La bolsa no vence en 6 meses.</Mute>
      </View>
    </Page>
  );
}
