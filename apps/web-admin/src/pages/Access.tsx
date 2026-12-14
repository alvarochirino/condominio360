import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { Badge, Empty, ErrorBox, fmtDateTime } from '../components/ui';

export function AccessPage() {
  const [date, setDate] = useState(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date()));
  const logs = useQuery({ queryKey: ['access-logs', date], queryFn: () => api.access.logs({ date }) });
  const passes = useQuery({ queryKey: ['passes'], queryFn: () => api.access.passes({ status: 'ACTIVE' }) });
  return (
    <div className="grid cols-2">
      <div className="card">
        <h2>
          Bitácora de portería
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={{ width: 170 }} />
        </h2>
        <ErrorBox error={logs.error} />
        {logs.data?.length === 0 && <Empty>Sin movimientos registrados.</Empty>}
        <table>
          <tbody>
            {logs.data?.map((l) => (
              <tr key={l.id}>
                <td>{new Date(l.createdAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</td>
                <td><Badge tone={l.direction === 'IN' ? 'ok' : 'info'}>{l.direction === 'IN' ? 'Ingreso' : 'Salida'}</Badge></td>
                <td><b>{l.visitorName}</b>{l.vehiclePlate && <div className="muted">Placa {l.vehiclePlate}</div>}</td>
                <td>{l.unitCode ?? '—'}</td>
                <td className="muted">{l.guardName}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card">
        <h2>Pases QR vigentes</h2>
        {passes.data?.length === 0 && <Empty>No hay pases activos.</Empty>}
        <table>
          <tbody>
            {passes.data?.map((p) => (
              <tr key={p.id}>
                <td><b>{p.visitorName}</b><div className="muted">{p.code}</div></td>
                <td>{p.unitCode}</td>
                <td className="muted">{fmtDateTime(p.validFrom)} → {fmtDateTime(p.validUntil)}</td>
                <td className="num">{p.uses}/{p.maxUses}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
