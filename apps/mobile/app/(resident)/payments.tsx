import { Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import type { AccountStatement } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { bs, dateLaPaz, fmt, shortD } from '../../src/format';
import { Big, Box, Money, Mute, Page, Sec, Sum } from '../../src/kit';
import { pendBreak } from '../../src/account';
import { MET } from '../../src/pay';
import { body, heading, useTheme } from '../../src/theme';
import { Button, Loading } from '../../src/ui';

/** Libro de la unidad: cargos (+) y pagos confirmados (−) con saldo corrido, del más nuevo al más viejo. */
function ledger(st: AccountStatement) {
  const rows = [
    ...st.charges.filter((c) => c.status !== 'VOID').map((c) => ({ id: c.id, d: c.createdAt, c: c.description, a: c.amountCents })),
    ...st.payments
      .filter((p) => p.status === 'CONFIRMED')
      .map((p) => ({ id: p.id, d: p.paidAt, c: `Pago ${MET[p.method] ?? p.method}${p.concept && p.concept !== 'Pago de expensas' ? ` · ${p.concept}` : ''}`, a: -p.amountCents })),
  ].sort((x, y) => (x.d < y.d ? -1 : x.d > y.d ? 1 : 0));
  let run = 0;
  return rows.map((l) => ({ ...l, run: (run += l.a) })).reverse();
}

export default function Payments() {
  const t = useTheme();
  const router = useRouter();
  const { unitId, membership, hasModule } = useAuth();
  const st = useQuery({ queryKey: ['statement', unitId], queryFn: () => api.finance.statement(unitId!), enabled: !!unitId });
  const units = useQuery({ queryKey: ['units', 'mine'], queryFn: api.units.mine, enabled: !!unitId });
  const wallet = useQuery({ queryKey: ['wallet', unitId], queryFn: () => api.smartcharge.wallet(unitId ?? undefined), enabled: hasModule('SMART_CHARGE') && !!unitId });
  const unit = units.data?.find((u) => u.id === unitId);
  const code = membership?.units[0]?.code ?? '';

  if (!unitId) return <Page><Big title="Pagos" sub="Tu usuario no tiene una unidad asignada." /></Page>;
  if (!st.data) return <Page><Big title="Pagos" /><Loading /></Page>;
  const b = st.data.balanceCents;
  const pend = pendBreak(st.data);

  return (
    <Page>
      <Big title="Pagos" sub={`Casa ${code}${unit ? ` · coeficiente ${fmt(unit.coefficient * 100, 3)} %` : ''}`} />
      <Box>
        <Mute>Saldo pendiente</Mute>
        <Money>{bs(b)}</Money>
        {pend.length > 0 && <Sum style={{ marginTop: 10 }} rows={pend.map((x) => ({ dt: x.c, dd: bs(x.a) }))} />}
        <View style={{ marginTop: 14 }}>
          <Button block title={b > 0 ? 'Pagá ahorita' : 'Nada que pagar, ¡bien pues!'} disabled={b <= 0} onPress={() => router.push('/(resident)/pagar')} />
        </View>
      </Box>

      {hasModule('SMART_CHARGE') && (
        <Box style={{ marginTop: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <View>
            <Mute>Bolsa de carga prepagada</Mute>
            <Text style={[heading(22, 800), { color: t.ink }]}>{`${fmt((wallet.data?.balanceWh ?? 0) / 1000, 1)} kWh`}</Text>
          </View>
          <Button small variant="soft" title="Recargar" onPress={() => router.push('/(resident)/packs')} />
        </Box>
      )}

      <Sec title="Estado de cuenta" />
      <View style={{ marginHorizontal: 16, backgroundColor: t.card, borderWidth: 1, borderColor: t.line, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 14 }}>
        {ledger(st.data).map((l, i, arr) => (
          <View key={l.id} style={{ paddingVertical: 11, borderBottomWidth: i === arr.length - 1 ? 0 : 1, borderBottomColor: t.line, gap: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text style={[body(14), { color: t.ink, flex: 1 }]}>{l.c}</Text>
              <Text style={[body(14, 700), { color: l.a < 0 ? t.green : t.ink, fontVariant: ['tabular-nums'] }]}>{l.a < 0 ? '− ' + bs(-l.a) : bs(l.a)}</Text>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <Text style={[body(12), { color: t.mute }]}>{shortD(dateLaPaz(l.d))}</Text>
              <Text style={[body(12), { color: t.mute }]}>{`Saldo ${bs(l.run)}`}</Text>
            </View>
          </View>
        ))}
      </View>
      <Text style={[body(12), { color: t.mute, marginTop: 12, marginHorizontal: 20 }]}>Expensas, carga de auto y moto, reservas y servicios van a la misma cuenta de tu unidad.</Text>
    </Page>
  );
}
