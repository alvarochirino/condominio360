/**
 * Vistas de administración de la fase 6 (contraparte de la app: Agenda, Servicios, Seguridad y Portería).
 * El prototipo admin v0.1 no las trae: se arman con sus mismas piezas (`panel`, `ph`, `form`, `stack`, `chip`).
 */
import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, SERVICE_CATEGORIES, type EventKind, type ServiceCategoryKey } from '@condominio360/shared';
import { api } from '../api';
import { EmergencyContactsPanel } from './Extensions9';
import { ErrorBox, parseBs, useToast } from '../components/ui';
import { hhmm, localDate } from '../lib/format';

const KIND: Record<EventKind, string> = { ACTIVIDAD: 'Actividad', AVISO: 'Aviso', ASAMBLEA: 'Asamblea', VERDE: 'Verde' };

/** Agenda del condominio: alta, lista y baja de actividades, avisos y asambleas. */
export function AgendaPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ['agenda', 'all'], queryFn: () => api.agenda.list({ all: true }) });
  const [f, setF] = useState({ kind: 'ACTIVIDAD' as EventKind, title: '', place: '', date: '', from: '', to: '', items: '' });
  const create = useMutation({
    mutationFn: () =>
      api.agenda.create({
        kind: f.kind,
        title: f.title.trim(),
        place: f.place.trim(),
        startsAt: new Date(`${f.date}T${f.from}:00-04:00`).toISOString(),
        timeLabel: f.to ? `${f.from}–${f.to}` : f.from,
        agendaItems: f.kind === 'ASAMBLEA' ? f.items.split('\n').map((x) => x.trim()).filter(Boolean) : [],
      }),
    onSuccess: () => {
      setF({ ...f, title: '', place: '', items: '' });
      toast('Publicado en la agenda; los residentes reciben el aviso.');
      void qc.invalidateQueries({ queryKey: ['agenda'] });
    },
  });
  const remove = useMutation({ mutationFn: (id: string) => api.agenda.remove(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['agenda'] }) });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <div className="grid2e" style={{ marginTop: 16 }}>
      <section className="panel">
        <div className="ph"><h2>Agenda del condominio</h2></div>
        <form className="form" onSubmit={onSubmit}>
          <label>Tipo
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as EventKind })}>
              {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label>Título<input required minLength={3} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Ej. Torneo de fulbito interbloques" /></label>
          <label>Lugar<input required value={f.place} onChange={(e) => setF({ ...f, place: e.target.value })} placeholder="Ej. Cancha polifuncional" /></label>
          <label>Fecha<input required type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label>Desde<input required type="time" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
          <label>Hasta (opcional)<input type="time" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
          {f.kind === 'ASAMBLEA' && (
            <label>Orden del día (uno por línea)<textarea value={f.items} onChange={(e) => setF({ ...f, items: e.target.value })} /></label>
          )}
          <ErrorBox error={create.error} />
          <button className="btn pri" disabled={create.isPending}>Publicar en la agenda</button>
        </form>
      </section>
      <section className="panel">
        <div className="ph"><h2>Próximas fechas</h2></div>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Fecha</th><th>Horario</th><th>Tipo</th><th>Título</th><th>Van</th><th /></tr></thead>
            <tbody>
              {list.data?.map((e) => (
                <tr key={e.id}>
                  <td>{localDate(new Date(e.startsAt))}</td>
                  <td>{e.timeLabel}</td>
                  <td><span className="chip">{KIND[e.kind]}</span></td>
                  <td>{e.title}<br /><span className="mute">{e.place}</span></td>
                  <td>{e.kind === 'AVISO' ? '–' : e.goingCount}</td>
                  <td><button className="btn sm warn" onClick={() => confirm('¿Quitar de la agenda?') && remove.mutate(e.id)}>Quitar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/** Reportes a seguridad desde la app (cámaras): portería y administración los atienden. */
export function SecurityPanel() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['incidents'], queryFn: () => api.security.incidents(), refetchInterval: 15_000 });
  const attend = useMutation({ mutationFn: (id: string) => api.security.attend(id), onSuccess: () => qc.invalidateQueries({ queryKey: ['incidents'] }) });
  return (
    <section className="panel">
      <div className="ph"><h2>Reportes a seguridad</h2></div>
      <ErrorBox error={attend.error} />
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>Hora</th><th>Tipo</th><th>Unidad</th><th>Cámara</th><th>Detalle</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {list.data?.length === 0 && <tr><td colSpan={7} className="mute">Sin reportes.</td></tr>}
            {list.data?.map((i) => (
              <tr key={i.id}>
                <td>{localDate(new Date(i.createdAt))} {hhmm(i.createdAt)}</td>
                <td>{i.type}</td>
                <td>{i.unitCode ?? i.reportedByName}</td>
                <td>{i.cameraName ?? '–'}</td>
                <td>{i.detail ?? '–'}</td>
                <td><span className={`chip ${i.status === 'ABIERTO' ? 'c-wait' : 'c-ok'}`}>{i.status === 'ABIERTO' ? 'Abierto' : 'Atendido'}</span></td>
                <td>{i.status === 'ABIERTO' && <button className="btn sm" disabled={attend.isPending} onClick={() => attend.mutate(i.id)}>Marcar atendido</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** Portería 24 horas (texto e interno que ve la app) y Servicios pa’ tu casa (catálogo y pedidos). */
export function GateAndServicesPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const condo = useQuery({ queryKey: ['condominium'], queryFn: api.condominiums.current });
  const [g, setG] = useState({ gateLabel: '', gatePhone: '' });
  useEffect(() => {
    if (condo.data) setG({ gateLabel: condo.data.settings.gateLabel, gatePhone: condo.data.settings.gatePhone ?? '' });
  }, [condo.data]);
  const saveGate = useMutation({
    mutationFn: () => api.condominiums.updateSettings({ gateLabel: g.gateLabel.trim(), gatePhone: g.gatePhone.trim() || undefined }),
    onSuccess: () => {
      toast('Portería actualizada.');
      void qc.invalidateQueries({ queryKey: ['condominium'] });
    },
  });

  const cat = useQuery({ queryKey: ['services', 'all'], queryFn: () => api.services.catalog(true) });
  const reqs = useQuery({ queryKey: ['service-requests', 'all'], queryFn: () => api.services.requests(), refetchInterval: 20_000 });
  const [n, setN] = useState<{ name: string; provider: string; price: string; unitLabel: string; icon: string; category: ServiceCategoryKey }>({ name: '', provider: '', price: '', unitLabel: '', icon: 'serv', category: 'hogar' });
  const [catFilter, setCatFilter] = useState<'' | ServiceCategoryKey>('');
  const catLabel = (k: string) => SERVICE_CATEGORIES.find((c) => c.key === k)?.label ?? k;
  const addItem = useMutation({
    mutationFn: () => api.services.createItem({ name: n.name.trim(), provider: n.provider.trim(), priceCents: n.price ? parseBs(n.price) : 0, unitLabel: n.unitLabel.trim() || 'por visita', icon: n.icon, category: n.category }),
    onSuccess: () => {
      setN({ name: '', provider: '', price: '', unitLabel: '', icon: 'serv', category: n.category });
      void qc.invalidateQueries({ queryKey: ['services'] });
    },
  });
  const toggle = useMutation({ mutationFn: (x: { id: string; active: boolean }) => api.services.updateItem(x.id, { active: x.active }), onSuccess: () => qc.invalidateQueries({ queryKey: ['services'] }) });
  const setStatus = useMutation({
    mutationFn: (x: { id: string; status: 'CONFIRMADO' | 'CANCELADO' }) => api.services.setStatus(x.id, x.status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['service-requests'] }),
  });
  const ST: Record<string, [string, string]> = { SOLICITADO: ['Solicitado', 'c-wait'], CONFIRMADO: ['Confirmado', 'c-info'], COMPLETADO: ['Completado', 'c-ok'], CANCELADO: ['Cancelado', 'c-red'] };

  return (
    <>
      <div className="grid2e" style={{ marginTop: 16 }}>
        <section className="panel">
          <div className="ph"><h2>Portería 24 horas</h2></div>
          <form className="form" onSubmit={(e) => { e.preventDefault(); saveGate.mutate(); }}>
            <label>Texto en la app<input required value={g.gateLabel} onChange={(e) => setG({ ...g, gateLabel: e.target.value })} placeholder="Interno 100" /></label>
            <label>Teléfono o interno IP (opcional)<input value={g.gatePhone} onChange={(e) => setG({ ...g, gatePhone: e.target.value })} placeholder="+591 3 3400000" /></label>
            <p className="mute">Si cargás un teléfono, «Llamar» en la app lo marca; si no, la llamada es simulada.</p>
            <ErrorBox error={saveGate.error} />
            <button className="btn pri" disabled={saveGate.isPending}>Guardar</button>
          </form>
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Servicios pa’ tu casa</h2>
            <select aria-label="Filtrar por categoría" value={catFilter} onChange={(e) => setCatFilter(e.target.value as '' | ServiceCategoryKey)} style={{ maxWidth: 240 }}>
              <option value="">Todas las categorías</option>
              {SERVICE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </div>
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Servicio</th><th>Proveedor</th><th>Precio</th><th /></tr></thead>
              <tbody>
                {cat.data?.filter((s) => !catFilter || s.category === catFilter).map((s) => (
                  <tr key={s.id} style={{ opacity: s.active ? 1 : 0.55 }}>
                    <td>{s.name}<br /><span className="mute">{catLabel(s.category)}</span></td>
                    <td>{s.provider}</td>
                    <td>{s.priceCents ? `${formatBs(s.priceCents)} ${s.unitLabel}` : 'Cotización'}</td>
                    <td><button className="btn sm" onClick={() => toggle.mutate({ id: s.id, active: !s.active })}>{s.active ? 'Pausar' : 'Habilitar'}</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form className="form" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); addItem.mutate(); }}>
            <label>Servicio<input required minLength={3} value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} /></label>
            <label>Proveedor<input required minLength={2} value={n.provider} onChange={(e) => setN({ ...n, provider: e.target.value })} /></label>
            <label>Precio (Bs, vacío = cotización)<input inputMode="decimal" value={n.price} onChange={(e) => setN({ ...n, price: e.target.value })} /></label>
            <label>Unidad de cobro<input value={n.unitLabel} onChange={(e) => setN({ ...n, unitLabel: e.target.value })} placeholder="por visita" /></label>
            <label>Categoría
              <select value={n.category} onChange={(e) => setN({ ...n, category: e.target.value as ServiceCategoryKey })}>
                {SERVICE_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
              </select>
            </label>
            {SERVICE_CATEGORIES.find((c) => c.key === n.category)?.urgent && <p className="mute">En esta categoría el residente pide sin fecha ni hora y administración recibe un aviso urgente.</p>}
            <label>Ícono
              <select value={n.icon} onChange={(e) => setN({ ...n, icon: e.target.value })}>
                {[['serv', 'Herramientas'], ['home', 'Casa'], ['leaf', 'Jardín'], ['car', 'Auto'], ['box', 'Lavandería'], ['visit', 'Personas']].map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
            <ErrorBox error={addItem.error ?? toggle.error} />
            <button className="btn pri" disabled={addItem.isPending}>Agregar servicio</button>
          </form>
        </section>
      </div>
      <div style={{ marginTop: 16 }}>
        <EmergencyContactsPanel />
      </div>
      <section className="panel" style={{ marginTop: 16 }}>
        <div className="ph"><h2>Pedidos de servicios</h2></div>
        <ErrorBox error={setStatus.error} />
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Fecha</th><th>Servicio</th><th>Unidad</th><th>Indicaciones</th><th>Estado</th><th /></tr></thead>
            <tbody>
              {reqs.data?.length === 0 && <tr><td colSpan={6} className="mute">Sin pedidos.</td></tr>}
              {reqs.data?.map((r) => (
                <tr key={r.id}>
                  <td>{r.date} {r.time}{r.urgent && <><br /><span className="chip c-red">Urgente</span></>}</td>
                  <td>{r.serviceName}<br /><span className="mute">{r.provider} · {catLabel(r.category)}</span></td>
                  <td>{r.unitCode}</td>
                  <td>{r.notes ?? '–'}</td>
                  <td><span className={`chip ${ST[r.status][1]}`}>{ST[r.status][0]}{r.rating ? ` · ★ ${r.rating}` : ''}</span></td>
                  <td>
                    {r.status === 'SOLICITADO' && (
                      <div className="acts">
                        <button className="btn sm" onClick={() => setStatus.mutate({ id: r.id, status: 'CONFIRMADO' })}>Confirmar</button>
                        <button className="btn sm warn" onClick={() => setStatus.mutate({ id: r.id, status: 'CANCELADO' })}>Cancelar</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
