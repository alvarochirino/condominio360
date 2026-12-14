import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, LABELS } from '@condominio360/shared';
import { api } from '../api';
import { Badge, Empty, ErrorBox, fmtDateTime, Modal, parseBs } from '../components/ui';

export function ReservationsPage() {
  const qc = useQueryClient();
  const [newArea, setNewArea] = useState(false);
  const areas = useQuery({ queryKey: ['areas'], queryFn: api.reservations.areas });
  const list = useQuery({
    queryKey: ['reservations'],
    queryFn: () => api.reservations.list({ from: new Date(Date.now() - 86_400_000).toISOString() }),
  });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'APPROVED' | 'REJECTED' }) => api.reservations.setStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reservations'] }),
  });

  return (
    <div className="grid2e">
      <div className="panel">
        <h2>Próximas reservas</h2>
        <ErrorBox error={list.error ?? setStatus.error} />
        {list.data?.length === 0 && <Empty>Sin reservas próximas.</Empty>}
        <table>
          <tbody>
            {list.data?.map((r) => (
              <tr key={r.id}>
                <td>
                  <b>{r.commonAreaName}</b>
                  <div className="mute">{fmtDateTime(r.startsAt)} – {new Date(r.endsAt).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit' })}</div>
                </td>
                <td>{r.unitCode}</td>
                <td><Badge tone={r.status === 'APPROVED' ? 'ok' : r.status === 'PENDING' ? 'warn' : 'err'}>{LABELS.reservationStatus[r.status]}</Badge></td>
                <td className="num">
                  {r.status === 'PENDING' && (
                    <span className="acts" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn sm pri" onClick={() => setStatus.mutate({ id: r.id, status: 'APPROVED' })}>Aprobar</button>
                      <button className="btn sm warn" onClick={() => setStatus.mutate({ id: r.id, status: 'REJECTED' })}>Rechazar</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="panel">
        <h2>Áreas comunes <button className="btn sm pri" onClick={() => setNewArea(true)}>Nueva área</button></h2>
        <table>
          <tbody>
            {areas.data?.map((a) => (
              <tr key={a.id}>
                <td><b>{a.name}</b><div className="mute">{a.description}</div></td>
                <td>{a.openTime}–{a.closeTime}</td>
                <td className="num">{a.priceCents ? formatBs(a.priceCents) : 'Sin costo'}</td>
                <td>{a.requiresApproval ? <Badge tone="warn">Con aprobación</Badge> : <Badge tone="ok">Directa</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {newArea && <NewArea onClose={() => setNewArea(false)} onDone={() => { setNewArea(false); void qc.invalidateQueries({ queryKey: ['areas'] }); }} />}
    </div>
  );
}

function NewArea({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: '', description: '', capacity: '', price: '0', openTime: '08:00', closeTime: '22:00', requiresApproval: true });
  const m = useMutation({
    mutationFn: () =>
      api.reservations.createArea({
        name: f.name,
        description: f.description || null,
        capacity: f.capacity ? Number(f.capacity) : null,
        priceCents: parseBs(f.price || '0'),
        openTime: f.openTime,
        closeTime: f.closeTime,
        requiresApproval: f.requiresApproval,
      }),
    onSuccess: onDone,
  });
  return (
    <Modal title="Nueva área común" onClose={onClose}>
      <form className="fstack" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <label>Nombre<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label>Descripción<textarea value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
        <div className="form">
          <label>Capacidad<input type="number" value={f.capacity} onChange={(e) => setF({ ...f, capacity: e.target.value })} /></label>
          <label>Precio (Bs)<input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
          <label>Abre<input type="time" value={f.openTime} onChange={(e) => setF({ ...f, openTime: e.target.value })} /></label>
          <label>Cierra<input type="time" value={f.closeTime} onChange={(e) => setF({ ...f, closeTime: e.target.value })} /></label>
        </div>
        <label style={{ display: 'flex', gap: 8 }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={f.requiresApproval} onChange={(e) => setF({ ...f, requiresApproval: e.target.checked })} />
          Requiere aprobación de la administración
        </label>
        <ErrorBox error={m.error} />
        <button className="btn pri" disabled={m.isPending}>Guardar</button>
      </form>
    </Modal>
  );
}
