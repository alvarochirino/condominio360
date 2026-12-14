import { useState } from 'react';
import { Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, LABELS } from '@condominio360/shared';
import { api } from '../../src/api';
import { useAuth } from '../../src/auth';
import { Badge, Button, Card, Chip, ErrorText, Field, fmtDate, H2, Loading, P, Row, Screen } from '../../src/ui';

export default function Payments() {
  const { unitId } = useAuth();
  const qc = useQueryClient();
  const st = useQuery({ queryKey: ['statement', unitId], queryFn: () => api.finance.statement(unitId!), enabled: !!unitId });
  const [amount, setAmount] = useState('');
  const [reference, setReference] = useState('');
  const [method, setMethod] = useState<'QR' | 'TRANSFER'>('QR');
  const [receipt, setReceipt] = useState<{ uri: string; name: string; type: string } | null>(null);

  const pay = useMutation({
    mutationFn: async () => {
      let receiptFileId: string | undefined;
      if (receipt) {
        const form = new FormData();
        form.append('file', { uri: receipt.uri, name: receipt.name, type: receipt.type } as unknown as Blob);
        receiptFileId = (await api.files.upload(form)).id;
      }
      const cents = Math.round(Number(amount.replace(',', '.')) * 100);
      return api.finance.createPayment({ unitId: unitId!, amountCents: cents, method, reference: reference || undefined, receiptFileId });
    },
    onSuccess: () => {
      setAmount('');
      setReference('');
      setReceipt(null);
      void qc.invalidateQueries({ queryKey: ['statement'] });
    },
  });

  async function pickReceipt() {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!r.canceled && r.assets[0]) {
      const a = r.assets[0];
      setReceipt({ uri: a.uri, name: a.fileName ?? 'comprobante.jpg', type: a.mimeType ?? 'image/jpeg' });
    }
  }

  if (!unitId) return <Screen title="Pagos"><P>Tu usuario no tiene una unidad asignada.</P></Screen>;
  if (!st.data) return <Screen title="Pagos"><Loading /></Screen>;
  const d = st.data;

  return (
    <Screen title="Pagos" subtitle={`Unidad ${d.unit.code}`} onRefresh={() => void st.refetch()} refreshing={st.isFetching}>
      <Card tone={d.balanceCents > 0 ? 'accent' : 'primary'}>
        <P muted>Saldo actual</P>
        <P bold size={28}>{formatBs(d.balanceCents)}</P>
        {d.balanceCents < 0 && <Badge tone="ok" label="Saldo a favor" />}
        {d.overdueCents > 0 && <Badge tone="err" label={`Vencido: ${formatBs(d.overdueCents)}`} />}
      </Card>

      <Card>
        <H2>Informar un pago</H2>
        <P muted>Pagá por QR o transferencia y adjuntá el comprobante. La administración lo confirma y se imputa a tus cargos más antiguos.</P>
        <Row gap={8}>
          <Chip label="QR" active={method === 'QR'} onPress={() => setMethod('QR')} />
          <Chip label="Transferencia" active={method === 'TRANSFER'} onPress={() => setMethod('TRANSFER')} />
        </Row>
        <Field label="Importe (Bs)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" placeholder={(Math.max(0, d.balanceCents) / 100).toFixed(2)} />
        <Field label="N.º de operación" value={reference} onChangeText={setReference} />
        <Button variant="secondary" small title={receipt ? 'Cambiar comprobante' : 'Adjuntar comprobante'} onPress={pickReceipt} />
        {receipt && <Image source={{ uri: receipt.uri }} style={{ width: '100%', height: 140, borderRadius: 12 }} resizeMode="cover" />}
        <ErrorText error={pay.error} />
        {pay.isSuccess && <Badge tone="ok" label="Pago informado: queda por confirmar" />}
        <Button title="Enviar pago" onPress={() => pay.mutate()} loading={pay.isPending} disabled={!amount} />
      </Card>

      <H2>Movimientos</H2>
      {d.charges.map((c) => (
        <Card key={c.id}>
          <Row>
            <P bold>{c.description}</P>
          </Row>
          <P muted>{LABELS.chargeType[c.type]} · vence {fmtDate(c.dueDate)}</P>
          <Row gap={10}>
            <P bold>{formatBs(c.amountCents)}</P>
            <Badge tone={c.status === 'PAID' ? 'ok' : c.status === 'PARTIAL' ? 'info' : 'warn'} label={c.status === 'PAID' ? 'Pagado' : c.status === 'PARTIAL' ? `Pagado ${formatBs(c.paidCents)}` : 'Pendiente'} />
          </Row>
        </Card>
      ))}
      {d.payments.length > 0 && <H2>Pagos informados</H2>}
      {d.payments.map((p) => (
        <Card key={p.id}>
          <Row gap={10}>
            <P bold>{formatBs(p.amountCents)}</P>
            <Badge tone={p.status === 'CONFIRMED' ? 'ok' : p.status === 'REJECTED' ? 'err' : 'warn'} label={LABELS.paymentStatus[p.status]} />
          </Row>
          <P muted>{fmtDate(p.paidAt)} · {p.method}{p.reference ? ` · ${p.reference}` : ''}</P>
          {p.rejectionReason && <P>{p.rejectionReason}</P>}
        </Card>
      ))}
    </Screen>
  );
}
