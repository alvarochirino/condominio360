import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, LABELS, type CommonArea } from '@condominio360/shared';
import { api } from '../../src/api';
import { Badge, Button, Card, Chip, ErrorText, fmtDate, fmtTime, H2, P, Row, Screen } from '../../src/ui';

const DURATIONS = [1, 2, 3, 4, 6];

export default function Reservations() {
  const qc = useQueryClient();
  const areas = useQuery({ queryKey: ['areas'], queryFn: api.reservations.areas });
  const mine = useQuery({ queryKey: ['reservations', 'mine'], queryFn: () => api.reservations.list({ mine: true }) });
  const [area, setArea] = useState<CommonArea | null>(null);
  const [day, setDay] = useState(1);
  const [hour, setHour] = useState<number | null>(null);
  const [hours, setHours] = useState(2);

  const date = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + day);
    d.setHours(0, 0, 0, 0);
    return d;
  }, [day]);

  const busy = useQuery({
    queryKey: ['reservations', 'area', area?.id, day],
    queryFn: () => api.reservations.list({ commonAreaId: area!.id, from: date.toISOString(), to: new Date(date.getTime() + 86_400_000).toISOString() }),
    enabled: !!area,
  });

  const hoursAvailable = useMemo(() => {
    if (!area) return [];
    const open = Number(area.openTime.slice(0, 2));
    const close = Number(area.closeTime.slice(0, 2)) || 24;
    const list: number[] = [];
    for (let h = open; h + hours <= close; h++) {
      const s = new Date(date.getTime() + h * 3_600_000);
      const e = new Date(s.getTime() + hours * 3_600_000);
      if (s < new Date()) continue;
      const clash = busy.data?.some((r) => new Date(r.startsAt) < e && new Date(r.endsAt) > s);
      if (!clash) list.push(h);
    }
    return list;
  }, [area, date, hours, busy.data]);

  const create = useMutation({
    mutationFn: () => {
      const s = new Date(date.getTime() + hour! * 3_600_000);
      return api.reservations.create({ commonAreaId: area!.id, startsAt: s.toISOString(), endsAt: new Date(s.getTime() + hours * 3_600_000).toISOString() });
    },
    onSuccess: () => {
      setHour(null);
      setArea(null);
      void qc.invalidateQueries({ queryKey: ['reservations'] });
    },
  });
  const cancel = useMutation({ mutationFn: (id: string) => api.reservations.cancel(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['reservations'] }) });

  return (
    <Screen title="Reservas" subtitle="Áreas comunes" onRefresh={() => void mine.refetch()} refreshing={mine.isFetching}>
      {!!mine.data?.length && <H2>Mis reservas</H2>}
      {mine.data?.filter((r) => r.status !== 'CANCELLED').map((r) => (
        <Card key={r.id}>
          <Row gap={10}>
            <P bold>{r.commonAreaName}</P>
            <Badge tone={r.status === 'APPROVED' ? 'ok' : r.status === 'PENDING' ? 'warn' : 'err'} label={LABELS.reservationStatus[r.status]} />
          </Row>
          <P muted>{fmtDate(r.startsAt)} · {fmtTime(r.startsAt)} – {fmtTime(r.endsAt)}</P>
          {new Date(r.startsAt) > new Date() && <Button small variant="secondary" title="Cancelar" onPress={() => cancel.mutate(r.id)} />}
        </Card>
      ))}

      <H2>Nueva reserva</H2>
      {areas.data?.map((a) => (
        <Card key={a.id} tone={area?.id === a.id ? 'primary' : undefined}>
          <P bold>{a.name}</P>
          <P muted>{a.description}</P>
          <P muted>{a.openTime}–{a.closeTime} · {a.priceCents ? formatBs(a.priceCents) : 'Sin costo'}{a.requiresApproval ? ' · requiere aprobación' : ''}</P>
          {area?.id !== a.id && <Button small variant="secondary" title="Elegir" onPress={() => { setArea(a); setHour(null); }} />}
          {area?.id === a.id && (
            <>
              <Row gap={6} wrap>
                {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                  const dt = new Date();
                  dt.setDate(dt.getDate() + d);
                  return <Chip key={d} label={d === 0 ? 'Hoy' : dt.toLocaleDateString('es-BO', { weekday: 'short', day: 'numeric' })} active={day === d} onPress={() => { setDay(d); setHour(null); }} />;
                })}
              </Row>
              <P muted>Duración</P>
              <Row gap={6} wrap>
                {DURATIONS.map((h) => <Chip key={h} label={`${h} h`} active={hours === h} onPress={() => { setHours(h); setHour(null); }} />)}
              </Row>
              <P muted>Hora de inicio</P>
              <Row gap={6} wrap>
                {hoursAvailable.length === 0 && <P muted>No hay horarios libres ese día.</P>}
                {hoursAvailable.map((h) => <Chip key={h} label={`${String(h).padStart(2, '0')}:00`} active={hour === h} onPress={() => setHour(h)} />)}
              </Row>
              <ErrorText error={create.error} />
              <Button title="Reservar" disabled={hour === null} loading={create.isPending} onPress={() => create.mutate()} />
            </>
          )}
        </Card>
      ))}
    </Screen>
  );
}
