import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Asset, MaintenanceTicket, TicketKind, TicketPriority, TicketStatus } from '@condominio360/shared';
import { api } from '../api';
import { Chip, type ChipKind, useToast } from '../components/ui';
import { localDate } from '../lib/format';

const DAY = 86_400_000;
const PRIO: Partial<Record<TicketPriority, string>> = { LOW: 'baja', MEDIUM: 'media', HIGH: 'alta', URGENT: 'alta' };
const TYPE: Record<TicketKind, string> = { PREVENTIVE: 'preventivo', CORRECTIVE: 'correctivo' };
const ST: Record<TicketStatus, { k: ChipKind; l: string }> = {
  OPEN: { k: 'abierta', l: 'Abierta' },
  IN_PROGRESS: { k: 'encurso', l: 'En curso' },
  RESOLVED: { k: 'cerrada', l: 'Cerrada' },
  CLOSED: { k: 'cerrada', l: 'Cerrada' },
};
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error');
/** `dateAbs` del prototipo: fecha local aaaa-mm-dd. */
const dateAbs = (iso: string | null) => (iso ? localDate(new Date(iso)) : '–');
const otId = (t: MaintenanceTicket) => `OT-${t.number ?? t.id.slice(-4)}`;

/** `V.facility` del prototipo admin. */
export function MaintenancePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const titleRef = useRef<HTMLInputElement>(null);
  const tickets = useQuery({ queryKey: ['tickets'], queryFn: () => api.maintenance.list() });
  const assets = useQuery({ queryKey: ['assets'], queryFn: api.maintenance.assets });
  const list = assets.data ?? [];
  const orders = tickets.data ?? [];
  const [f, setF] = useState<{ assetId: string; title: string; kind: TicketKind; priority: TicketPriority }>({
    assetId: '',
    title: '',
    kind: 'PREVENTIVE',
    priority: 'MEDIUM',
  });
  const assetId = f.assetId || list[0]?.id || '';
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['tickets'] });
    void qc.invalidateQueries({ queryKey: ['assets'] });
    void qc.invalidateQueries({ queryKey: ['chargers'] });
  };
  const create = useMutation({
    mutationFn: () => api.maintenance.createOrder({ ...f, assetId, title: f.title.trim() }),
    onSuccess: (t) => {
      toast(`${otId(t)} creada.`);
      setF({ ...f, title: '' });
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const next = useMutation({
    mutationFn: (t: MaintenanceTicket) => api.maintenance.update(t.id, { status: t.status === 'OPEN' ? 'IN_PROGRESS' : 'CLOSED' }),
    onSuccess: refresh,
    onError: (e) => toast(errMsg(e)),
  });

  const now = Date.now();
  const vencidos = list.filter((a) => a.nextDueAt && +new Date(a.nextDueAt) < now).length;
  const abiertas = orders.filter((o) => o.status !== 'CLOSED' && o.status !== 'RESOLVED').length;
  const program = (a: Asset) => {
    setF({ ...f, assetId: a.id, title: 'Mantenimiento preventivo programado' });
    titleRef.current?.focus();
    titleRef.current?.scrollIntoView({ block: 'center' });
  };

  return (
    <>
      <header className="vh">
        <div>
          <h1>Infraestructura y mantenimiento</h1>
          <p className="sub">{list.length} activos · {vencidos} con mantenimiento vencido · {abiertas} órdenes abiertas</p>
        </div>
      </header>
      <section className="panel">
        <div className="ph"><h2>Órdenes de trabajo</h2></div>
        <form className="form" style={{ marginBottom: 12 }} onSubmit={(e) => { e.preventDefault(); if (assetId) create.mutate(); }}>
          <label htmlFor="oA">Activo
            <select id="oA" value={assetId} onChange={(e) => setF({ ...f, assetId: e.target.value })}>
              {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <label htmlFor="oT">Trabajo
            <input id="oT" ref={titleRef} required minLength={3} maxLength={120} placeholder="Describa el trabajo" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
          </label>
          <label htmlFor="oY">Tipo
            <select id="oY" value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as TicketKind })}>
              <option value="PREVENTIVE">Preventivo</option>
              <option value="CORRECTIVE">Correctivo</option>
            </select>
          </label>
          <label htmlFor="oP">Prioridad
            <select id="oP" value={f.priority} onChange={(e) => setF({ ...f, priority: e.target.value as TicketPriority })}>
              <option value="LOW">baja</option>
              <option value="MEDIUM">media</option>
              <option value="HIGH">alta</option>
            </select>
          </label>
          <button className="btn pri" type="submit" disabled={create.isPending}>Crear orden</button>
        </form>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr><th>Orden</th><th>Activo</th><th>Trabajo</th><th>Tipo</th><th>Prioridad</th><th>Proveedor</th><th>Estado</th><th></th></tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const prio = PRIO[o.priority] ?? 'media';
                const st = ST[o.status];
                return (
                  <tr key={o.id}>
                    <td><b>{otId(o)}</b>{o.source === 'CHARGER_FAULT' && <> <span className="mute">auto</span></>}</td>
                    <td>{o.assetName ?? (o.unitCode ? `Unidad ${o.unitCode}` : '–')}</td>
                    <td>{o.title}</td>
                    <td>{TYPE[o.kind]}</td>
                    <td><Chip kind={prio === 'alta' ? 'alta' : undefined}>{prio}</Chip></td>
                    <td>{o.provider ?? 'Por asignar'}</td>
                    <td><Chip kind={st.k}>{st.l}</Chip></td>
                    <td>
                      {st.k !== 'cerrada' && (
                        <button className="btn sm" disabled={next.isPending} onClick={() => next.mutate(o)}>
                          {o.status === 'OPEN' ? 'Iniciar' : 'Cerrar'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="note">Al cerrar una orden de cargador, el equipo vuelve a quedar disponible en Movilidad eléctrica.</p>
      </section>
      <section className="panel">
        <div className="ph"><h2>Inventario de activos</h2></div>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr><th>Código</th><th>Activo</th><th>Sistema</th><th className="num">Frecuencia</th><th>Último</th><th>Próximo</th><th>Garantía</th><th></th></tr>
            </thead>
            <tbody>
              {list.map((a) => {
                const nx = a.nextDueAt ? +new Date(a.nextDueAt) : now;
                const due: ChipKind = nx < now ? 'vencido' : nx < now + 15 * DAY ? 'proximo' : 'ok';
                return (
                  <tr key={a.id}>
                    <td>{a.code}</td>
                    <td>{a.name}</td>
                    <td>{a.category}</td>
                    <td className="num">{a.periodDays} días</td>
                    <td>{dateAbs(a.lastServiceAt)}</td>
                    <td><Chip kind={due}>{dateAbs(a.nextDueAt)}</Chip></td>
                    <td>{a.warrantyUntil && +new Date(a.warrantyUntil) >= now ? 'Vigente' : 'Vencida'}</td>
                    <td><button className="btn sm" onClick={() => program(a)}>Programar</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
