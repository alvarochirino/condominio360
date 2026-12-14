import { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../../src/api';
import { Badge, Button, Card, Chip, ErrorText, Field, fmtTime, H2, P, Row, Screen } from '../../src/ui';

export default function GuardParcels() {
  const qc = useQueryClient();
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.units.list() });
  const waiting = useQuery({ queryKey: ['parcels', 'RECEIVED'], queryFn: () => api.parcels.list({ status: 'RECEIVED' }) });
  const [search, setSearch] = useState('');
  const [unitId, setUnitId] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [carrier, setCarrier] = useState('');

  const filtered = useMemo(
    () => (units.data ?? []).filter((u) => !search || u.code.toLowerCase().includes(search.toLowerCase())).slice(0, 12),
    [units.data, search],
  );

  const create = useMutation({
    mutationFn: () => api.parcels.create({ unitId: unitId!, description, carrier: carrier || undefined }),
    onSuccess: () => {
      setDescription('');
      setCarrier('');
      setUnitId(null);
      void qc.invalidateQueries({ queryKey: ['parcels'] });
    },
  });
  const deliver = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string }) => api.parcels.deliver(id, to),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['parcels'] }),
  });

  return (
    <Screen title="Paquetería" onRefresh={() => void waiting.refetch()} refreshing={waiting.isFetching}>
      <Card>
        <H2>Registrar paquete</H2>
        <Field label="Buscar unidad" value={search} onChangeText={setSearch} autoCapitalize="characters" />
        <Row gap={6} wrap>
          {filtered.map((u) => <Chip key={u.id} label={u.code} active={unitId === u.id} onPress={() => setUnitId(u.id)} />)}
        </Row>
        <Field label="Descripción" value={description} onChangeText={setDescription} placeholder="Caja mediana" />
        <Field label="Empresa" value={carrier} onChangeText={setCarrier} placeholder="DHL, PedidosYa…" />
        <ErrorText error={create.error} />
        <Button title="Registrar y avisar" disabled={!unitId || description.length < 2} loading={create.isPending} onPress={() => create.mutate()} />
      </Card>
      <H2>En portería ({waiting.data?.length ?? 0})</H2>
      {waiting.data?.map((p) => (
        <Card key={p.id}>
          <Row gap={10}>
            <Badge tone="warn" label={p.unitCode ?? ''} />
            <P bold>{p.description}</P>
          </Row>
          <P muted>{p.carrier ?? ''} · {fmtTime(p.receivedAt)}</P>
          <Button
            small
            variant="secondary"
            title="Entregar"
            onPress={() =>
              Alert.prompt
                ? Alert.prompt('¿Quién recibe?', undefined, (to) => to && deliver.mutate({ id: p.id, to }))
                : deliver.mutate({ id: p.id, to: `Residente ${p.unitCode}` })
            }
          />
        </Card>
      ))}
    </Screen>
  );
}
