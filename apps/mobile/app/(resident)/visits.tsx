import { useState } from 'react';
import { Share, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AccessPass } from '@condominio360/shared';
import { api } from '../../src/api';
import { Badge, Button, Card, Chip, ErrorText, Field, fmtDate, fmtTime, H2, P, Row, Screen } from '../../src/ui';

const VALIDITY = [
  ['Hoy', 0],
  ['24 h', 24],
  ['Fin de semana', 72],
] as const;

export default function Visits() {
  const qc = useQueryClient();
  const passes = useQuery({ queryKey: ['passes', 'mine'], queryFn: () => api.access.passes({ mine: true }) });
  const [name, setName] = useState('');
  const [plate, setPlate] = useState('');
  const [hours, setHours] = useState<number>(0);
  const [shown, setShown] = useState<AccessPass | null>(null);

  const create = useMutation({
    mutationFn: () => {
      const from = new Date();
      const until = new Date();
      if (hours === 0) until.setHours(23, 59, 0, 0);
      else until.setTime(from.getTime() + hours * 3_600_000);
      return api.access.createPass({ visitorName: name, vehiclePlate: plate || undefined, validFrom: from.toISOString(), validUntil: until.toISOString(), maxUses: hours > 24 ? 6 : 2 });
    },
    onSuccess: (p) => {
      setShown(p);
      setName('');
      setPlate('');
      void qc.invalidateQueries({ queryKey: ['passes'] });
    },
  });
  const revoke = useMutation({ mutationFn: (id: string) => api.access.revokePass(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['passes'] }) });

  return (
    <Screen title="Visitas" subtitle="Pases QR para tus invitados" onRefresh={() => void passes.refetch()} refreshing={passes.isFetching}>
      {shown && (
        <Card tone="primary" style={{ alignItems: 'center' }}>
          <H2>Pase para {shown.visitorName}</H2>
          <View style={{ backgroundColor: '#fff', padding: 14, borderRadius: 14 }}>
            <QRCode value={shown.code} size={200} />
          </View>
          <P bold>{shown.code}</P>
          <P muted>Válido hasta {fmtDate(shown.validUntil)} {fmtTime(shown.validUntil)}</P>
          <Button title="Compartir por WhatsApp" onPress={() => void Share.share({ message: `Tu pase de ingreso al condominio: ${shown.code}\nMostrá este código en portería. Válido hasta ${fmtDate(shown.validUntil)} ${fmtTime(shown.validUntil)}.` })} />
          <Button small variant="secondary" title="Cerrar" onPress={() => setShown(null)} />
        </Card>
      )}

      <Card>
        <H2>Nuevo pase</H2>
        <Field label="Nombre de la visita" value={name} onChangeText={setName} />
        <Field label="Placa del vehículo (opcional)" value={plate} onChangeText={setPlate} autoCapitalize="characters" />
        <Row gap={8} wrap>
          {VALIDITY.map(([label, h]) => <Chip key={label} label={label} active={hours === h} onPress={() => setHours(h)} />)}
        </Row>
        <ErrorText error={create.error} />
        <Button title="Generar QR" disabled={name.length < 2} loading={create.isPending} onPress={() => create.mutate()} />
      </Card>

      <H2>Mis pases</H2>
      {passes.data?.map((p) => (
        <Card key={p.id}>
          <Row gap={10}>
            <P bold>{p.visitorName}</P>
            <Badge tone={p.status === 'ACTIVE' ? 'ok' : p.status === 'USED' ? 'info' : undefined} label={p.status === 'ACTIVE' ? 'Activo' : p.status === 'USED' ? 'Usado' : p.status === 'REVOKED' ? 'Anulado' : 'Vencido'} />
          </Row>
          <P muted>{fmtDate(p.validFrom)} → {fmtDate(p.validUntil)} {fmtTime(p.validUntil)} · usos {p.uses}/{p.maxUses}</P>
          {p.status === 'ACTIVE' && (
            <Row gap={8}>
              <Button small variant="secondary" title="Ver QR" onPress={() => setShown(p)} />
              <Button small variant="danger" title="Anular" onPress={() => revoke.mutate(p.id)} />
            </Row>
          )}
        </Card>
      ))}
    </Screen>
  );
}
