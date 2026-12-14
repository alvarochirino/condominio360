import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../api';
import { Badge, Empty, ErrorBox, fmtDateTime } from '../components/ui';

export function ParcelsPage() {
  const qc = useQueryClient();
  const [status, setStatus] = useState<'RECEIVED' | 'DELIVERED'>('RECEIVED');
  const list = useQuery({ queryKey: ['parcels', status], queryFn: () => api.parcels.list({ status }) });
  const units = useQuery({ queryKey: ['units', ''], queryFn: () => api.units.list() });
  const [f, setF] = useState({ unitId: '', description: '', carrier: '' });
  const create = useMutation({
    mutationFn: () => api.parcels.create({ unitId: f.unitId, description: f.description, carrier: f.carrier || undefined }),
    onSuccess: () => {
      setF({ unitId: '', description: '', carrier: '' });
      void qc.invalidateQueries({ queryKey: ['parcels'] });
    },
  });
  const deliver = useMutation({
    mutationFn: ({ id, to }: { id: string; to: string }) => api.parcels.deliver(id, to),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['parcels'] }),
  });

  return (
    <div className="grid" style={{ gap: '1.2rem' }}>
      <form className="card stack" onSubmit={(e) => { e.preventDefault(); create.mutate(); }}>
        <h2>Registrar paquete recibido</h2>
        <div className="row">
          <label>Unidad
            <select required value={f.unitId} onChange={(e) => setF({ ...f, unitId: e.target.value })}>
              <option value="">Elegí…</option>
              {units.data?.map((u) => <option key={u.id} value={u.id}>{u.code}</option>)}
            </select>
          </label>
          <label>Descripción<input required value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Caja mediana" /></label>
          <label>Empresa<input value={f.carrier} onChange={(e) => setF({ ...f, carrier: e.target.value })} placeholder="DHL, PedidosYa…" /></label>
        </div>
        <ErrorBox error={create.error} />
        <div><button disabled={create.isPending}>Registrar y avisar al residente</button></div>
      </form>
      <div className="card">
        <div className="actions" style={{ marginBottom: '0.8rem' }}>
          <button className={status === 'RECEIVED' ? '' : 'secondary'} onClick={() => setStatus('RECEIVED')}>En portería</button>
          <button className={status === 'DELIVERED' ? '' : 'secondary'} onClick={() => setStatus('DELIVERED')}>Entregados</button>
        </div>
        <ErrorBox error={deliver.error} />
        {list.data?.length === 0 && <Empty>Sin paquetes.</Empty>}
        <table>
          <tbody>
            {list.data?.map((p) => (
              <tr key={p.id}>
                <td>{fmtDateTime(p.receivedAt)}</td>
                <td><b>{p.unitCode}</b></td>
                <td>{p.description}<div className="muted">{p.carrier}</div></td>
                <td>{p.status === 'DELIVERED' ? <Badge tone="ok">Entregado a {p.deliveredTo}</Badge> : <Badge tone="warn">En portería</Badge>}</td>
                <td className="num">
                  {p.status === 'RECEIVED' && (
                    <button className="small" onClick={() => { const to = prompt('¿Quién recibe?'); if (to) deliver.mutate({ id: p.id, to }); }}>Entregar</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
