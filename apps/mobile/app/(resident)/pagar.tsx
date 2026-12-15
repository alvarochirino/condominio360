import { useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { bs } from '../../src/format';
import { Hdr, Money, Mute, Opt, Page, Seg } from '../../src/kit';
import { PM, useSheet } from '../../src/pay';
import { Button, Loading } from '../../src/ui';
import { pendBreak } from '../../src/account';

/** `P.pagar`: monto (saldo total o sólo expensas), medio de pago y «Continuar» → `paySheet`. */
export default function Pagar() {
  const { unitId } = useAuth();
  const { payMethod, setPayMethod, paySheet } = useSheet();
  const [payAmt, setPayAmt] = useState<'total' | 'exp'>('total');
  const st = useQuery({ queryKey: ['statement', unitId], queryFn: () => api.finance.statement(unitId!), enabled: !!unitId });

  if (!st.data) return <Page><Hdr title="Pagar" /><Loading /></Page>;
  const b = st.data.balanceCents;
  const exp = pendBreak(st.data).filter((x) => x.type === 'EXPENSA').reduce((a, x) => a + x.a, 0);
  const amt = payAmt === 'exp' && exp > 0 ? exp : b;
  const opts: { key: 'total' | 'exp'; label: string }[] = [{ key: 'total', label: 'Saldo total' }, ...(exp > 0 && exp < b ? [{ key: 'exp' as const, label: 'Solo expensas' }] : [])];

  return (
    <View style={{ flex: 1 }}>
      <Page>
        <Hdr title="Pagar" />
        <View style={{ paddingHorizontal: 18 }}>
          <View style={{ alignItems: 'center', marginTop: 6, marginBottom: 16 }}>
            <Mute>Monto a pagar</Mute>
            <Money size={42}>{bs(amt)}</Money>
          </View>
        </View>
        <Seg value={payAmt} options={opts} onChange={setPayAmt} style={{ paddingHorizontal: 18, paddingBottom: 14 }} />
        <View style={{ paddingHorizontal: 18, gap: 12 }}>
          {PM.map(([k, title, sub]) => (
            <Opt key={k} on={payMethod === k} onPress={() => setPayMethod(k)} title={title} sub={sub} />
          ))}
          <View style={{ marginTop: 6 }}>
            <Button block title="Continuar" disabled={amt <= 0} onPress={() => paySheet(amt, 'Pago de expensas')} />
          </View>
        </View>
      </Page>
    </View>
  );
}
