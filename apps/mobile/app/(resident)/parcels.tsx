import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/api';
import { Badge, Card, fmtDate, fmtTime, P, Row, Screen } from '../../src/ui';

export default function Parcels() {
  const q = useQuery({ queryKey: ['parcels', 'mine'], queryFn: () => api.parcels.list({ mine: true }) });
  return (
    <Screen title="Paquetes" subtitle="Portería" onRefresh={() => void q.refetch()} refreshing={q.isFetching}>
      {q.data?.length === 0 && <P muted>No tenés paquetes registrados.</P>}
      {q.data?.map((p) => (
        <Card key={p.id} tone={p.status === 'RECEIVED' ? 'accent' : undefined}>
          <Row gap={10}>
            <P bold>{p.description}</P>
            <Badge tone={p.status === 'RECEIVED' ? 'warn' : 'ok'} label={p.status === 'RECEIVED' ? 'En portería' : 'Entregado'} />
          </Row>
          <P muted>{p.carrier ?? 'Sin empresa'} · llegó {fmtDate(p.receivedAt)} {fmtTime(p.receivedAt)}</P>
          {p.deliveredTo && <P muted>Entregado a {p.deliveredTo}</P>}
        </Card>
      ))}
    </Screen>
  );
}
