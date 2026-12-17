/**
 * EcoResidente en el panel (fase 12): catálogo de acciones y factores (de ejemplo), registros por unidad y
 * mes con exportación CSV, validación de acciones con foto y retos del mes. Estilo del prototipo admin.
 */
import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ECO_CATEGORIES, type EcoAction, type EcoCategory, type EcoLog } from '@condominio360/shared';
import { api } from '../api';
import { ErrorBox, Modal, useToast } from '../components/ui';
import { useCanManage } from './Extensions9';

const catLabel = (k: string) => ECO_CATEGORIES.find((c) => c.key === k)?.label ?? k;
const fmt = (n: number, d = 1) => n.toLocaleString('es-BO', { maximumFractionDigits: d });
const ST: Record<EcoLog['status'], [string, string]> = { VALIDADO: ['Validada', 'c-ok'], PENDIENTE: ['Por validar', 'c-wait'], RECHAZADO: ['Rechazada', 'c-red'] };
const thisMonth = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date()).slice(0, 7);

/** Descarga un CSV (separador «;» y BOM, se abre bien en Excel en español). */
function downloadCsv(name: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const blob = new Blob(['﻿' + rows.map((r) => r.map(esc).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function EcoPanel() {
  const canManage = useCanManage();
  if (!canManage) return null;
  return (
    <section className="panel" style={{ marginTop: 16 }}>
      <div className="ph">
        <h2>EcoResidente</h2>
      </div>
      <p className="mute" style={{ marginTop: 0 }}>
        Acciones sostenibles que registran los residentes. Puntos y CO₂e son estimados con factores <b>de ejemplo</b>; no son créditos de carbono.
      </p>
      <EcoLogs />
      <EcoChallenges />
      <EcoCatalog />
    </section>
  );
}

function EcoLogs() {
  const qc = useQueryClient();
  const toast = useToast();
  const [month, setMonth] = useState(thisMonth());
  const [status, setStatus] = useState('');
  const [photo, setPhoto] = useState<EcoLog | null>(null);
  const logs = useQuery({ queryKey: ['eco', 'admin-logs', month, status], queryFn: () => api.eco.logs({ all: true, month, status: status || undefined }) });
  const pending = useQuery({ queryKey: ['eco', 'admin-logs', 'pending'], queryFn: () => api.eco.logs({ all: true, status: 'PENDIENTE' }), refetchInterval: 30_000 });
  const review = useMutation({
    mutationFn: (x: { id: string; status: 'VALIDADO' | 'RECHAZADO'; note?: string }) => api.eco.review(x.id, { status: x.status, note: x.note }),
    onSuccess: (l) => {
      toast(l.status === 'VALIDADO' ? `Validada: +${l.points} puntos para ${l.unitCode}.` : 'Rechazada; se avisó al residente.');
      setPhoto(null);
      void qc.invalidateQueries({ queryKey: ['eco'] });
    },
  });
  const byUnit = useMemo(() => {
    const m = new Map<string, { n: number; co2: number; pts: number }>();
    for (const l of logs.data ?? []) {
      if (l.status !== 'VALIDADO') continue;
      const x = m.get(l.unitCode) ?? { n: 0, co2: 0, pts: 0 };
      x.n++;
      x.co2 += l.co2eKg;
      x.pts += l.points;
      m.set(l.unitCode, x);
    }
    return [...m.entries()].sort((a, b) => b[1].pts - a[1].pts);
  }, [logs.data]);
  const exportCsv = () =>
    downloadCsv(`ecoresidente-${month}.csv`, [
      ['Fecha', 'Unidad', 'Residente', 'Categoría', 'Acción', 'Cantidad', 'Unidad de medida', 'kg CO2e (estimado)', 'Litros', 'kWh', 'Puntos', 'Estado', 'Origen', 'Nota'],
      ...(logs.data ?? []).map((l) => [l.date, l.unitCode, l.userName ?? '', catLabel(l.category), l.actionLabel, l.quantity, l.unit, l.co2eKg, l.waterL, l.energyWh / 1000, l.points, ST[l.status][0], l.source === 'SMART_CHARGE' ? 'SMART CHARGE' : 'Manual', l.note ?? '']),
    ]);

  return (
    <>
      {!!pending.data?.length && (
        <>
          <h3 style={{ margin: '12px 0 6px' }}>Por validar ({pending.data.length})</h3>
          <div className="scroll">
            <table className="stack">
              <thead><tr><th>Fecha</th><th>Unidad</th><th>Acción</th><th>Foto</th><th /></tr></thead>
              <tbody>
                {pending.data.map((l) => (
                  <tr key={l.id}>
                    <td>{l.date}</td>
                    <td>{l.unitCode}<br /><span className="mute">{l.userName}</span></td>
                    <td>{l.actionLabel} × {fmt(l.quantity)}<br /><span className="mute">{l.note ?? ''}</span></td>
                    <td>{l.photoUrl ? <button className="btn sm" onClick={() => setPhoto(l)}>Ver foto</button> : <span className="mute">Sin foto</span>}</td>
                    <td>
                      <div className="acts">
                        <button className="btn sm pri" disabled={review.isPending} onClick={() => review.mutate({ id: l.id, status: 'VALIDADO' })}>Validar</button>
                        <button className="btn sm warn" disabled={review.isPending} onClick={() => { const note = window.prompt('Motivo (lo ve el residente):') ?? undefined; review.mutate({ id: l.id, status: 'RECHAZADO', note }); }}>Rechazar</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <ErrorBox error={review.error ?? logs.error} />
      <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap', margin: '14px 0 8px' }}>
        <label className="fl">Mes<input type="month" value={month} onChange={(e) => setMonth(e.target.value || thisMonth())} /></label>
        <label className="fl">Estado
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Todos</option>
            <option value="VALIDADO">Validadas</option>
            <option value="PENDIENTE">Por validar</option>
            <option value="RECHAZADO">Rechazadas</option>
          </select>
        </label>
        <button className="btn" onClick={exportCsv} disabled={!logs.data?.length}>Exportar CSV</button>
      </div>
      <div className="grid2e">
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Unidad</th><th>Acciones</th><th>kg CO₂e</th><th>Puntos</th></tr></thead>
            <tbody>
              {byUnit.map(([u, x]) => <tr key={u}><td>{u}</td><td>{x.n}</td><td>{fmt(x.co2)}</td><td>{x.pts}</td></tr>)}
              {!byUnit.length && <tr><td colSpan={4} className="mute">Sin acciones validadas en el mes.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="scroll" style={{ maxHeight: 320 }}>
          <table className="stack">
            <thead><tr><th>Fecha</th><th>Unidad</th><th>Acción</th><th>Estado</th></tr></thead>
            <tbody>
              {logs.data?.map((l) => (
                <tr key={l.id}>
                  <td>{l.date}</td>
                  <td>{l.unitCode}</td>
                  <td>{l.actionLabel} × {fmt(l.quantity)} {l.unit}{l.source === 'SMART_CHARGE' && <span className="mute"> · SMART CHARGE</span>}</td>
                  <td><span className={`chip ${ST[l.status][1]}`}>{ST[l.status][0]}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      {photo?.photoUrl && (
        <Modal title={`${photo.actionLabel} · ${photo.unitCode}`} sub={`${photo.date} · ${photo.userName ?? ''}`} onClose={() => setPhoto(null)}>
          <img src={photo.photoUrl} alt="Foto de respaldo" style={{ width: '100%', maxHeight: '60vh', objectFit: 'contain', borderRadius: 12 }} />
          <div className="acts" style={{ marginTop: 12 }}>
            <button className="btn pri" onClick={() => review.mutate({ id: photo.id, status: 'VALIDADO' })}>Validar</button>
            <button className="btn warn" onClick={() => review.mutate({ id: photo.id, status: 'RECHAZADO', note: window.prompt('Motivo (lo ve el residente):') ?? undefined })}>Rechazar</button>
          </div>
        </Modal>
      )}
    </>
  );
}

function EcoChallenges() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['eco', 'challenges'], queryFn: api.eco.challenges });
  const actions = useQuery({ queryKey: ['eco', 'actions', 'all'], queryFn: () => api.eco.actions(true) });
  const m = thisMonth();
  const last = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const [f, setF] = useState({ title: '', target: '', by: 'action' as 'action' | 'category', actionId: '', category: 'RESIDUOS' as EcoCategory, startDate: `${m}-01`, endDate: last });
  const add = useMutation({
    mutationFn: () => api.eco.createChallenge({ title: f.title.trim(), target: Number(f.target), startDate: f.startDate, endDate: f.endDate, ...(f.by === 'action' ? { actionId: f.actionId } : { category: f.category }) }),
    onSuccess: () => {
      setF({ ...f, title: '', target: '' });
      void qc.invalidateQueries({ queryKey: ['eco'] });
    },
  });
  const toggle = useMutation({ mutationFn: (x: { id: string; active: boolean }) => api.eco.updateChallenge(x.id, { active: x.active }), onSuccess: () => void qc.invalidateQueries({ queryKey: ['eco'] }) });
  const unit = f.by === 'action' ? actions.data?.find((a) => a.id === f.actionId)?.unit ?? '' : 'acciones';
  return (
    <>
      <h3 style={{ margin: '18px 0 6px' }}>Retos</h3>
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>Reto</th><th>Fechas</th><th>Avance</th><th /></tr></thead>
          <tbody>
            {list.data?.map((c) => (
              <tr key={c.id} style={{ opacity: c.active ? 1 : 0.55 }}>
                <td>{c.title}</td>
                <td>{c.startDate} → {c.endDate}</td>
                <td>{fmt(c.done)} / {fmt(c.target)} {c.unit} · {c.pct} %</td>
                <td><button className="btn sm" onClick={() => toggle.mutate({ id: c.id, active: !c.active })}>{c.active ? 'Pausar' : 'Publicar'}</button></td>
              </tr>
            ))}
            {!list.data?.length && <tr><td colSpan={4} className="mute">Sin retos todavía.</td></tr>}
          </tbody>
        </table>
      </div>
      <form className="form" style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
        <label>Título<input required minLength={4} maxLength={100} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Juntemos 200 kg de reciclables en diciembre" /></label>
        <label>Medir por
          <select value={f.by} onChange={(e) => setF({ ...f, by: e.target.value as 'action' | 'category' })}>
            <option value="action">Una acción (suma cantidades)</option>
            <option value="category">Una categoría (cuenta acciones)</option>
          </select>
        </label>
        {f.by === 'action' ? (
          <label>Acción
            <select required value={f.actionId} onChange={(e) => setF({ ...f, actionId: e.target.value })}>
              <option value="">Elegí…</option>
              {actions.data?.filter((a) => a.active).map((a) => <option key={a.id} value={a.id}>{a.label} ({a.unit})</option>)}
            </select>
          </label>
        ) : (
          <label>Categoría
            <select value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as EcoCategory })}>
              {ECO_CATEGORIES.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
        )}
        <label>Meta {unit && `(${unit})`}<input required type="number" min={1} value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} /></label>
        <label>Desde<input required type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} /></label>
        <label>Hasta<input required type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} /></label>
        <ErrorBox error={add.error ?? toggle.error} />
        <button className="btn pri" disabled={add.isPending}>Publicar reto</button>
      </form>
    </>
  );
}

function EcoCatalog() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ['eco', 'actions', 'all'], queryFn: () => api.eco.actions(true) });
  const [edit, setEdit] = useState<EcoAction | null>(null);
  const upd = useMutation({
    mutationFn: (x: { id: string } & Partial<EcoAction>) => {
      const { id, ...b } = x;
      return api.eco.updateAction(id, { label: b.label, co2eKgPerUnit: b.co2eKgPerUnit, waterLPerUnit: b.waterLPerUnit, energyWhPerUnit: b.energyWhPerUnit, pointsPerUnit: b.pointsPerUnit, maxPerDay: b.maxPerDay, requiresProof: b.requiresProof, active: b.active });
    },
    onSuccess: () => {
      setEdit(null);
      toast('Acción actualizada. Los registros nuevos usan los factores nuevos.');
      void qc.invalidateQueries({ queryKey: ['eco'] });
    },
  });
  return (
    <>
      <h3 style={{ margin: '18px 0 6px' }}>Catálogo de acciones <span className="mute">(factores de ejemplo)</span></h3>
      <div className="scroll">
        <table className="stack">
          <thead><tr><th>Acción</th><th>Por unidad</th><th>Puntos</th><th>Tope/día</th><th /></tr></thead>
          <tbody>
            {list.data?.map((a) => (
              <tr key={a.id} style={{ opacity: a.active ? 1 : 0.55 }}>
                <td>{a.label}<br /><span className="mute">{catLabel(a.category)}{a.requiresProof ? ' · con foto y validación' : ''}</span></td>
                <td>{fmt(a.co2eKgPerUnit, 4)} kg CO₂e / {a.unit}{a.waterLPerUnit ? ` · ${fmt(a.waterLPerUnit, 0)} L` : ''}{a.energyWhPerUnit ? ` · ${fmt(a.energyWhPerUnit / 1000, 2)} kWh` : ''}</td>
                <td>{fmt(a.pointsPerUnit, 2)}</td>
                <td>{a.maxPerDay ?? '–'}</td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn sm" onClick={() => setEdit(a)}>Editar</button>{' '}
                  <button className="btn sm" onClick={() => upd.mutate({ ...a, active: !a.active })}>{a.active ? 'Pausar' : 'Habilitar'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ErrorBox error={upd.error} />
      {edit && (
        <Modal title={edit.label} sub={`${catLabel(edit.category)} · por ${edit.unit}`} onClose={() => setEdit(null)}>
          <form className="form" onSubmit={(e) => { e.preventDefault(); upd.mutate(edit); }}>
            <label>Nombre<input required minLength={3} value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} /></label>
            <label>kg CO₂e por {edit.unit}<input type="number" step="any" min={0} value={edit.co2eKgPerUnit} onChange={(e) => setEdit({ ...edit, co2eKgPerUnit: Number(e.target.value) })} /></label>
            <label>Litros por {edit.unit}<input type="number" step="any" min={0} value={edit.waterLPerUnit} onChange={(e) => setEdit({ ...edit, waterLPerUnit: Number(e.target.value) })} /></label>
            <label>Wh por {edit.unit}<input type="number" step="any" min={0} value={edit.energyWhPerUnit} onChange={(e) => setEdit({ ...edit, energyWhPerUnit: Number(e.target.value) })} /></label>
            <label>Puntos por {edit.unit}<input type="number" step="any" min={0} value={edit.pointsPerUnit} onChange={(e) => setEdit({ ...edit, pointsPerUnit: Number(e.target.value) })} /></label>
            <label>Tope por día (vacío = sin tope)<input type="number" step="any" min={0} value={edit.maxPerDay ?? ''} onChange={(e) => setEdit({ ...edit, maxPerDay: e.target.value ? Number(e.target.value) : null })} /></label>
            <label className="fl" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <input type="checkbox" checked={edit.requiresProof} onChange={(e) => setEdit({ ...edit, requiresProof: e.target.checked })} />
              Pide foto y la valida administración
            </label>
            <ErrorBox error={upd.error} />
            <button className="btn pri" disabled={upd.isPending}>Guardar</button>
          </form>
        </Modal>
      )}
    </>
  );
}
