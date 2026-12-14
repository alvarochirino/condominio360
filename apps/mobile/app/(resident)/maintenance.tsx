import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LABELS, type TicketPriority } from '@condominio360/shared';
import { api } from '../../src/api';
import { Badge, Button, Card, Chip, ErrorText, Field, fmtDate, H2, P, Row, Screen } from '../../src/ui';

const PRIORITIES: [TicketPriority, string][] = [
  ['LOW', 'Baja'],
  ['MEDIUM', 'Media'],
  ['HIGH', 'Alta'],
  ['URGENT', 'Urgente'],
];

export default function Maintenance() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['tickets', 'mine'], queryFn: () => api.maintenance.list({ mine: true }) });
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [location, setLocation] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('MEDIUM');
  const create = useMutation({
    mutationFn: () => api.maintenance.create({ title, description, priority, location: location || undefined }),
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setLocation('');
      void qc.invalidateQueries({ queryKey: ['tickets'] });
    },
  });

  return (
    <Screen title="Mantenimiento" onRefresh={() => void list.refetch()} refreshing={list.isFetching}>
      <Card>
        <H2>Reportar un problema</H2>
        <Field label="¿Qué pasa?" value={title} onChangeText={setTitle} placeholder="Luz quemada en el pasillo" />
        <Field label="Detalle" value={description} onChangeText={setDescription} multiline />
        <Field label="Ubicación" value={location} onChangeText={setLocation} placeholder="Manzano C, frente a C-07" />
        <Row gap={6} wrap>
          {PRIORITIES.map(([k, l]) => <Chip key={k} label={l} active={priority === k} onPress={() => setPriority(k)} />)}
        </Row>
        <ErrorText error={create.error} />
        <Button title="Enviar reporte" disabled={title.length < 3 || description.length < 3} loading={create.isPending} onPress={() => create.mutate()} />
      </Card>
      <H2>Mis reportes</H2>
      {list.data?.map((t) => (
        <Card key={t.id}>
          <Row gap={10}>
            <P bold>{t.title}</P>
            <Badge tone={t.status === 'RESOLVED' || t.status === 'CLOSED' ? 'ok' : 'warn'} label={LABELS.ticketStatus[t.status]} />
          </Row>
          <P muted>{fmtDate(t.createdAt)} · {t.description}</P>
        </Card>
      ))}
    </Screen>
  );
}
