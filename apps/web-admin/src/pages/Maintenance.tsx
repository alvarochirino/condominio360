import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LABELS, type TicketStatus } from '@condominio360/shared';
import { api } from '../api';
import { Badge, Empty, ErrorBox, fmtDateTime } from '../components/ui';

const PRIORITY_TONE = { LOW: undefined, MEDIUM: 'info', HIGH: 'warn', URGENT: 'err' } as const;
const PRIORITY_LABEL = { LOW: 'Baja', MEDIUM: 'Media', HIGH: 'Alta', URGENT: 'Urgente' } as const;

export function MaintenancePage() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['tickets'], queryFn: () => api.maintenance.list() });
  const update = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TicketStatus }) => api.maintenance.update(id, { status }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tickets'] }),
  });
  return (
    <div className="card">
      <h2>Mantenimiento y órdenes de trabajo</h2>
      <ErrorBox error={list.error ?? update.error} />
      {list.data?.length === 0 && <Empty>Sin tickets registrados.</Empty>}
      <table>
        <thead><tr><th>Ticket</th><th>Origen</th><th>Prioridad</th><th>Estado</th><th>Creado</th><th /></tr></thead>
        <tbody>
          {list.data?.map((t) => (
            <tr key={t.id}>
              <td><b>{t.title}</b><div className="muted">{t.description}</div><div className="muted">{[t.unitCode && `Unidad ${t.unitCode}`, t.location, t.reportedByName].filter(Boolean).join(' · ')}</div></td>
              <td>{t.source === 'CHARGER_FAULT' ? <Badge tone="warn">⚡ Automático</Badge> : <Badge>Manual</Badge>}</td>
              <td><Badge tone={PRIORITY_TONE[t.priority]}>{PRIORITY_LABEL[t.priority]}</Badge></td>
              <td>
                <select value={t.status} onChange={(e) => update.mutate({ id: t.id, status: e.target.value as TicketStatus })} style={{ width: 140 }}>
                  {Object.entries(LABELS.ticketStatus).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </td>
              <td className="muted">{fmtDateTime(t.createdAt)}</td>
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
