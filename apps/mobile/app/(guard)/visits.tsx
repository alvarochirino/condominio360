import { useQuery } from '@tanstack/react-query';
import { api } from '../../src/api';
import { Badge, Card, fmtTime, P, Row, Screen } from '../../src/ui';

export default function GuardVisits() {
  const q = useQuery({ queryKey: ['access-logs', 'today'], queryFn: () => api.access.logs(), refetchInterval: 30_000 });
  return (
    <Screen title="Bitácora de hoy" onRefresh={() => void q.refetch()} refreshing={q.isFetching}>
      {q.data?.length === 0 && <P muted>Sin movimientos todavía.</P>}
      {q.data?.map((l) => (
        <Card key={l.id}>
          <Row gap={10}>
            <Badge tone={l.direction === 'IN' ? 'ok' : 'info'} label={l.direction === 'IN' ? 'Ingreso' : 'Salida'} />
            <P bold>{l.visitorName}</P>
          </Row>
          <P muted>{fmtTime(l.createdAt)} · Unidad {l.unitCode ?? '—'}{l.vehiclePlate ? ` · ${l.vehiclePlate}` : ''}</P>
        </Card>
      ))}
    </Screen>
  );
}
