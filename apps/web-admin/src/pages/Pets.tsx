/**
 * Mascotas (fase 14, extensión aprobada — ADR 0004): registro por unidad, reservas, servicios y proveedores,
 * consejos, veterinarias y normas. Mismas piezas del prototipo admin (`panel`, `ph`, `form`, `stack`, `chip`, `seg`).
 */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  PET_BOOKING_LABEL,
  PET_SERVICE_KINDS,
  PET_SPECIES,
  PET_TIP_KINDS,
  type PetBooking,
  type PetBookingStatus,
  type PetServiceItem,
  type PetServiceKind,
  type PetSpecies,
  type PetTip,
  type PetTipKind,
  type VetContact,
} from '@condominio360/shared';
import { api } from '../api';
import { Chip, ErrorBox, Kpi, Modal, parseBs, useToast } from '../components/ui';
import { bs } from '../lib/format';

type Tab = 'registro' | 'reservas' | 'servicios' | 'consejos' | 'vets' | 'normas';
const TABS: [Tab, string][] = [
  ['registro', 'Registro'],
  ['reservas', 'Reservas'],
  ['servicios', 'Servicios y proveedores'],
  ['consejos', 'Consejos'],
  ['vets', 'Veterinarias'],
  ['normas', 'Normas'],
];
const sp = (k: string | null) => (k ? PET_SPECIES.find((s) => s.key === k)?.label ?? k : 'Todas');
const kindLabel = (k: string) => PET_SERVICE_KINDS.find((x) => x.key === k)?.label ?? k;
const dt = (iso: string) => new Date(iso).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const CHIP: Record<PetBookingStatus, string> = { SOLICITADA: 'pendiente', CONFIRMADA: 'ok', EN_CURSO: 'encurso', FINALIZADA: '', CANCELADA: 'falla' };
/** Próximos pasos permitidos (la API responde 409 a cualquier otro). */
const NEXT: Record<PetBookingStatus, PetBookingStatus[]> = { SOLICITADA: ['CONFIRMADA', 'CANCELADA'], CONFIRMADA: ['EN_CURSO', 'CANCELADA'], EN_CURSO: ['FINALIZADA'], FINALIZADA: [], CANCELADA: [] };

export function PetsPage() {
  const [tab, setTab] = useState<Tab>('registro');
  return (
    <div className="view">
      <div className="seg" style={{ marginBottom: 16, flexWrap: 'wrap', width: 'fit-content' }}>
        {TABS.map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      {tab === 'registro' && <Registry />}
      {tab === 'reservas' && <Bookings />}
      {tab === 'servicios' && <Services />}
      {tab === 'consejos' && <Tips />}
      {tab === 'vets' && <Vets />}
      {tab === 'normas' && <Rules />}
    </div>
  );
}

function Registry() {
  const [species, setSpecies] = useState('');
  const [overdue, setOverdue] = useState(false);
  const q = useQuery({ queryKey: ['pets', 'admin', species, overdue], queryFn: () => api.pets.admin({ species: species || undefined, overdue: overdue || undefined }) });
  const rows = q.data ?? [];
  return (
    <>
      <div className="kpis" style={{ marginBottom: 16 }}>
        <Kpi label="Mascotas registradas" value={rows.filter((p) => p.active).length} />
        <Kpi label="Unidades con mascotas" value={new Set(rows.filter((p) => p.active).map((p) => p.unitId)).size} />
        <Kpi label="Con vacunas vencidas" value={rows.filter((p) => p.vaccinesOverdue > 0).length} tone="red" />
        <Kpi label="Con vacunas por vencer" value={rows.filter((p) => p.vaccinesDue > 0).length} tone="sun" />
      </div>
      <section className="panel">
        <div className="ph">
          <h2>Registro por unidad</h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <select value={species} onChange={(e) => setSpecies(e.target.value)} aria-label="Especie">
              <option value="">Todas las especies</option>
              {PET_SPECIES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input type="checkbox" checked={overdue} onChange={(e) => setOverdue(e.target.checked)} /> Vacunas vencidas
            </label>
          </div>
        </div>
        <ErrorBox error={q.error} />
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Unidad</th><th>Mascota</th><th>Especie</th><th>Dueño</th><th>Registro municipal</th><th>Vacunas</th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id} style={{ opacity: p.active ? 1 : 0.5 }}>
                  <td>{p.unitCode}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      {p.photoUrl ? <img src={p.photoUrl} alt="" style={{ width: 34, height: 34, borderRadius: 17, objectFit: 'cover' }} /> : null}
                      <span>{p.name}{!p.active && ' (baja)'}</span>
                    </div>
                  </td>
                  <td>{[sp(p.species), p.breed, p.color].filter(Boolean).join(' · ')}</td>
                  <td>{p.ownerName}</td>
                  <td>{p.municipalRegistry ?? '—'}</td>
                  <td>
                    {p.vaccinesOverdue > 0 && <Chip kind="falla">{p.vaccinesOverdue} vencida{p.vaccinesOverdue > 1 ? 's' : ''}</Chip>}{' '}
                    {p.vaccinesDue > 0 && <Chip kind="pendiente">{p.vaccinesDue} por vencer</Chip>}
                    {!p.vaccinesOverdue && !p.vaccinesDue && <Chip kind="ok">Al día</Chip>}
                  </td>
                </tr>
              ))}
              {q.data && !rows.length && <tr><td colSpan={6} className="mute">Sin mascotas registradas.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mute" style={{ marginBottom: 0 }}>Portería sólo ve nombre, especie, color y foto. La ficha de salud la ven la unidad y administración.</p>
      </section>
    </>
  );
}

function Bookings() {
  const qc = useQueryClient();
  const toast = useToast();
  const [status, setStatus] = useState('');
  const [edit, setEdit] = useState<PetBooking | null>(null);
  const q = useQuery({ queryKey: ['pets', 'bookings', 'all', status], queryFn: () => api.pets.bookings({ all: true, status: status || undefined }) });
  const move = useMutation({
    mutationFn: (x: { id: string; status?: PetBookingStatus; assignedTo?: string; report?: string }) => api.pets.updateBooking(x.id, { status: x.status, assignedTo: x.assignedTo, report: x.report }),
    onSuccess: (b) => {
      toast(`Reserva ${PET_BOOKING_LABEL[b.status].toLowerCase()}. Se avisó a la unidad.`);
      setEdit(null);
      void qc.invalidateQueries({ queryKey: ['pets'] });
    },
  });
  return (
    <section className="panel">
      <div className="ph">
        <h2>Reservas</h2>
        <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Estado">
          <option value="">Todas</option>
          {Object.entries(PET_BOOKING_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      <ErrorBox error={q.error ?? move.error} />
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>Fecha</th><th>Unidad</th><th>Servicio</th><th>Importe</th><th>Estado</th><th /></tr></thead>
          <tbody>
            {q.data?.map((b) => (
              <tr key={b.id}>
                <td>{dt(b.startAt)}{b.nights ? <><br /><span className="mute">{b.nights} noche{b.nights > 1 ? 's' : ''}</span></> : null}</td>
                <td>{b.unitCode}<br /><span className="mute">{b.petName}</span></td>
                <td>{b.itemName}<br /><span className="mute">{b.provider}{b.assignedTo ? ` · ${b.assignedTo}` : ''}</span>{b.notes ? <><br /><span className="mute">«{b.notes}»</span></> : null}</td>
                <td>{bs(b.priceCents)}<br /><span className="mute">{b.billing === 'EXPENSAS' ? 'A la cuenta al finalizar' : b.paid ? 'Pagado' : 'Pago pendiente'}</span></td>
                <td><Chip kind={(CHIP[b.status] || undefined) as never}>{PET_BOOKING_LABEL[b.status]}</Chip>{b.rating ? <><br /><span className="mute">{'★'.repeat(b.rating)}</span></> : null}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  {NEXT[b.status].map((s) => (
                    <button key={s} className={`btn sm${s === 'CANCELADA' ? ' warn' : ' pri'}`} style={{ marginRight: 4 }} disabled={move.isPending} onClick={() => (s !== 'CANCELADA' || confirm('¿Cancelar la reserva?')) && move.mutate({ id: b.id, status: s })}>
                      {{ CONFIRMADA: 'Confirmar', EN_CURSO: 'Iniciar', FINALIZADA: 'Finalizar', CANCELADA: 'Cancelar', SOLICITADA: '' }[s]}
                    </button>
                  ))}
                  <button className="btn sm" onClick={() => setEdit(b)}>Detalle</button>
                </td>
              </tr>
            ))}
            {q.data && !q.data.length && <tr><td colSpan={6} className="mute">Sin reservas.</td></tr>}
          </tbody>
        </table>
      </div>
      {edit && <BookingEdit b={edit} onClose={() => setEdit(null)} onSave={(x) => move.mutate({ id: edit.id, ...x })} pending={move.isPending} />}
    </section>
  );
}

function BookingEdit({ b, onClose, onSave, pending }: { b: PetBooking; onClose: () => void; onSave: (x: { assignedTo: string; report: string }) => void; pending: boolean }) {
  const [f, setF] = useState({ assignedTo: b.assignedTo ?? '', report: b.report ?? '' });
  return (
    <Modal title={`${b.itemName} · ${b.petName}`} sub={`${b.unitCode} · ${dt(b.startAt)}`} onClose={onClose}>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); onSave(f); }}>
        <label>A cargo de<input maxLength={80} value={f.assignedTo} onChange={(e) => setF({ ...f, assignedTo: e.target.value })} placeholder="Nombre del paseador o cuidador" /></label>
        <label>Informe pa’ la familia<textarea maxLength={500} value={f.report} onChange={(e) => setF({ ...f, report: e.target.value })} placeholder="Paseó 45 minutos, tomó agua y volvió tranquilo." /></label>
        <button className="btn pri" disabled={pending}>Guardar</button>
      </form>
    </Modal>
  );
}

function Services() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['pets', 'admin-services'], queryFn: () => api.pets.adminServices() });
  const blank = { kind: 'PASEO' as PetServiceKind, name: '', provider: '', price: '', period: 'UNICO' as 'UNICO' | 'NOCHE', description: '' };
  const [f, setF] = useState(blank);
  const [edit, setEdit] = useState<PetServiceItem | null>(null);
  const create = useMutation({
    mutationFn: () => api.pets.createService({ kind: f.kind, name: f.name.trim(), provider: f.provider.trim(), priceCents: parseBs(f.price), period: f.kind === 'HOSPEDAJE' ? 'NOCHE' : f.period, description: f.description.trim() || null }),
    onSuccess: () => {
      setF(blank);
      toast('Servicio agregado.');
      void qc.invalidateQueries({ queryKey: ['pets'] });
    },
  });
  const upd = useMutation({
    mutationFn: (s: PetServiceItem) => api.pets.updateService(s.id, { name: s.name, provider: s.provider, priceCents: s.priceCents, description: s.description, active: s.active }),
    onSuccess: () => {
      setEdit(null);
      toast('Servicio actualizado.');
      void qc.invalidateQueries({ queryKey: ['pets'] });
    },
  });
  return (
    <div className="grid2e">
      <section className="panel">
        <div className="ph"><h2>Servicios y proveedores</h2></div>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Tipo</th><th>Servicio</th><th>Precio</th><th /></tr></thead>
            <tbody>
              {q.data?.map((s) => (
                <tr key={s.id} style={{ opacity: s.active ? 1 : 0.5 }}>
                  <td>{kindLabel(s.kind)}</td>
                  <td>{s.name}<br /><span className="mute">{s.provider}</span></td>
                  <td>{bs(s.priceCents)}{s.period === 'NOCHE' ? ' / noche' : ''}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn sm" onClick={() => setEdit(s)}>Editar</button>{' '}
                    <button className="btn sm" onClick={() => upd.mutate({ ...s, active: !s.active })}>{s.active ? 'Pausar' : 'Habilitar'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mute" style={{ marginBottom: 0 }}>Precios de ejemplo, configurables. El precio de cada reserva lo calcula el sistema (hospedaje: noches × precio).</p>
        <ErrorBox error={upd.error} />
      </section>
      <section className="panel">
        <div className="ph"><h2>Nuevo servicio</h2></div>
        <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate(); }}>
          <label>Tipo
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PetServiceKind })}>
              {PET_SERVICE_KINDS.map((k) => <option key={k.key} value={k.key}>{k.label}</option>)}
            </select>
          </label>
          <label>Servicio<input required minLength={3} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Proveedor<input required minLength={2} maxLength={80} value={f.provider} onChange={(e) => setF({ ...f, provider: e.target.value })} /></label>
          <label>Precio (Bs){f.kind === 'HOSPEDAJE' ? ' por noche' : ''}<input required inputMode="decimal" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} placeholder="35,00" /></label>
          <label>Descripción<input maxLength={300} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
          <ErrorBox error={create.error} />
          <button className="btn pri" disabled={create.isPending}>Agregar</button>
        </form>
      </section>
      {edit && (
        <Modal title={edit.name} sub={kindLabel(edit.kind)} onClose={() => setEdit(null)}>
          <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); upd.mutate(edit); }}>
            <label>Servicio<input required minLength={3} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label>Proveedor<input required minLength={2} value={edit.provider} onChange={(e) => setEdit({ ...edit, provider: e.target.value })} /></label>
            <label>Precio (Bs){edit.period === 'NOCHE' ? ' por noche' : ''}<input required inputMode="decimal" defaultValue={(edit.priceCents / 100).toFixed(2).replace('.', ',')} onChange={(e) => setEdit({ ...edit, priceCents: parseBs(e.target.value) })} /></label>
            <label>Descripción<input maxLength={300} value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value || null })} /></label>
            <ErrorBox error={upd.error} />
            <button className="btn pri" disabled={upd.isPending}>Guardar</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Tips() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['pets', 'admin-tips'], queryFn: () => api.pets.adminTips() });
  const blank = { kind: 'CUIDADO' as PetTipKind, species: '' as PetSpecies | '', minMonths: '', maxMonths: '', title: '', body: '' };
  const [f, setF] = useState(blank);
  const create = useMutation({
    mutationFn: () => api.pets.createTip({ kind: f.kind, species: f.species || null, minMonths: f.minMonths ? Number(f.minMonths) : null, maxMonths: f.maxMonths ? Number(f.maxMonths) : null, title: f.title.trim(), body: f.body.trim() }),
    onSuccess: () => {
      setF(blank);
      toast('Consejo publicado.');
      void qc.invalidateQueries({ queryKey: ['pets'] });
    },
  });
  const toggle = useMutation({ mutationFn: (t: PetTip) => api.pets.updateTip(t.id, { active: !t.active }), onSuccess: () => void qc.invalidateQueries({ queryKey: ['pets'] }) });
  const age = (t: PetTip) => (t.minMonths == null && t.maxMonths == null ? 'Toda edad' : `${t.minMonths ?? 0}–${t.maxMonths ?? '∞'} meses`);
  return (
    <div className="grid2e">
      <section className="panel">
        <div className="ph"><h2>Consejos</h2></div>
        <div className="scroll" style={{ maxHeight: 560 }}>
          <table className="stack">
            <thead><tr><th>Consejo</th><th>Pa’</th><th /></tr></thead>
            <tbody>
              {q.data?.map((t) => (
                <tr key={t.id} style={{ opacity: t.active ? 1 : 0.5 }}>
                  <td><b>{t.title}</b><br /><span className="mute">{PET_TIP_KINDS[t.kind]}</span></td>
                  <td>{sp(t.species)}<br /><span className="mute">{age(t)}</span></td>
                  <td><button className="btn sm" onClick={() => toggle.mutate(t)}>{t.active ? 'Ocultar' : 'Mostrar'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ErrorBox error={toggle.error} />
      </section>
      <section className="panel">
        <div className="ph"><h2>Nuevo consejo</h2></div>
        <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate(); }}>
          <label>Categoría
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PetTipKind })}>
              {Object.entries(PET_TIP_KINDS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
          <label>Especie
            <select value={f.species} onChange={(e) => setF({ ...f, species: e.target.value as PetSpecies | '' })}>
              <option value="">Todas</option>
              {PET_SPECIES.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
            </select>
          </label>
          <label>Edad desde (meses)<input type="number" min={0} max={400} value={f.minMonths} onChange={(e) => setF({ ...f, minMonths: e.target.value })} /></label>
          <label>Edad hasta (meses)<input type="number" min={0} max={400} value={f.maxMonths} onChange={(e) => setF({ ...f, maxMonths: e.target.value })} /></label>
          <label>Título<input required minLength={3} maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label>Consejo<textarea required minLength={10} maxLength={800} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
          <ErrorBox error={create.error} />
          <button className="btn pri" disabled={create.isPending}>Publicar</button>
        </form>
      </section>
    </div>
  );
}

function Vets() {
  const qc = useQueryClient();
  const toast = useToast();
  const q = useQuery({ queryKey: ['pets', 'vets'], queryFn: () => api.pets.vets() });
  const blank = { name: '', phone: '', address: '', is24h: false };
  const [f, setF] = useState(blank);
  const [edit, setEdit] = useState<VetContact | null>(null);
  const refresh = () => void qc.invalidateQueries({ queryKey: ['pets'] });
  const create = useMutation({ mutationFn: () => api.pets.createVet({ name: f.name.trim(), phone: f.phone.replace(/[\s-]/g, ''), address: f.address.trim() || null, is24h: f.is24h }), onSuccess: () => { setF(blank); toast('Veterinaria agregada.'); refresh(); } });
  const upd = useMutation({ mutationFn: (v: VetContact) => api.pets.updateVet(v.id, { name: v.name, phone: v.phone.replace(/[\s-]/g, ''), address: v.address, is24h: v.is24h }), onSuccess: () => { setEdit(null); toast('Veterinaria actualizada.'); refresh(); } });
  const del = useMutation({ mutationFn: (id: string) => api.pets.deleteVet(id), onSuccess: () => { toast('Veterinaria quitada.'); refresh(); } });
  return (
    <div className="grid2e">
      <section className="panel">
        <div className="ph"><h2>Veterinarias de referencia</h2></div>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Veterinaria</th><th>Teléfono</th><th /></tr></thead>
            <tbody>
              {q.data?.map((v) => (
                <tr key={v.id}>
                  <td>{v.name} {v.is24h && <Chip kind="falla">24 h</Chip>}<br /><span className="mute">{v.address ?? ''}</span></td>
                  <td>{v.phone}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="btn sm" onClick={() => setEdit(v)}>Editar</button>{' '}
                    <button className="btn sm warn" onClick={() => confirm(`¿Quitar ${v.name}?`) && del.mutate(v.id)}>Quitar</button>
                  </td>
                </tr>
              ))}
              {q.data && !q.data.length && <tr><td colSpan={3} className="mute">Sin veterinarias cargadas.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mute" style={{ marginBottom: 0 }}>Las de 24 h aparecen primero en el botón de emergencia de la app.</p>
        <ErrorBox error={del.error} />
      </section>
      <section className="panel">
        <div className="ph"><h2>Nueva veterinaria</h2></div>
        <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate(); }}>
          <label>Nombre<input required minLength={3} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Teléfono<input required inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} placeholder="+591 3 3000000" /></label>
          <label>Dirección<input maxLength={120} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} /></label>
          <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={f.is24h} onChange={(e) => setF({ ...f, is24h: e.target.checked })} /> Atiende emergencias 24 h</label>
          <ErrorBox error={create.error} />
          <button className="btn pri" disabled={create.isPending}>Agregar</button>
        </form>
      </section>
      {edit && (
        <Modal title={edit.name} onClose={() => setEdit(null)}>
          <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); upd.mutate(edit); }}>
            <label>Nombre<input required minLength={3} value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
            <label>Teléfono<input required value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></label>
            <label>Dirección<input value={edit.address ?? ''} onChange={(e) => setEdit({ ...edit, address: e.target.value || null })} /></label>
            <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}><input type="checkbox" checked={edit.is24h} onChange={(e) => setEdit({ ...edit, is24h: e.target.checked })} /> Atiende emergencias 24 h</label>
            <ErrorBox error={upd.error} />
            <button className="btn pri" disabled={upd.isPending}>Guardar</button>
          </form>
        </Modal>
      )}
    </div>
  );
}

function Rules() {
  const toast = useToast();
  const qc = useQueryClient();
  const home = useQuery({ queryKey: ['pets', 'admin-rules'], queryFn: () => api.pets.home() });
  const [text, setText] = useState<string | null>(null);
  const value = text ?? (home.data?.rules ?? []).join('\n');
  const save = useMutation({
    mutationFn: () => api.pets.setRules(value.split('\n').map((x) => x.trim()).filter(Boolean)),
    onSuccess: (r) => {
      toast(`${r.rules.length} norma${r.rules.length === 1 ? '' : 's'} publicada${r.rules.length === 1 ? '' : 's'} en la app.`);
      setText(null);
      void qc.invalidateQueries({ queryKey: ['pets'] });
    },
  });
  return (
    <section className="panel" style={{ maxWidth: 720 }}>
      <div className="ph"><h2>Normas pa’ mascotas</h2></div>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
        <label>Una norma por línea (hasta 20)<textarea rows={10} value={value} onChange={(e) => setText(e.target.value)} placeholder={'Perros siempre con correa en las áreas comunes\nLevantá lo que deja tu mascota'} /></label>
        <ErrorBox error={save.error ?? home.error} />
        <button className="btn pri" disabled={save.isPending}>Publicar normas</button>
      </form>
    </section>
  );
}
