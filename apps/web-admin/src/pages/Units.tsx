import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, LABELS, type Unit } from '@condominio360/shared';
import { api } from '../api';
import { Badge, Empty, ErrorBox, fmtDate, Modal } from '../components/ui';

export function UnitsPage() {
  const qc = useQueryClient();
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Unit | null>(null);
  const [creating, setCreating] = useState(false);
  const units = useQuery({ queryKey: ['units', search], queryFn: () => api.units.list(search || undefined) });

  return (
    <div className="panel">
      <h2>
        Unidades
        <span className="acts">
          <input placeholder="Buscar código o residente" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 240 }} />
          <button className="btn pri" onClick={() => setCreating(true)}>Nueva unidad</button>
        </span>
      </h2>
      <ErrorBox error={units.error} />
      {units.data?.length === 0 && <Empty>No hay unidades registradas.</Empty>}
      {!!units.data?.length && (
        <table>
          <thead>
            <tr>
              <th>Código</th>
              <th>Bloque / piso</th>
              <th>Residentes</th>
              <th className="num">Coeficiente</th>
              <th className="num">Saldo</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {units.data.map((u) => (
              <tr key={u.id}>
                <td><b>{u.code}</b></td>
                <td>{[u.block, u.floor].filter(Boolean).join(' · ') || '—'}</td>
                <td>{u.residents.map((r) => r.fullName).join(', ') || <span className="mute">Sin residentes</span>}</td>
                <td className="num">{(u.coefficient * 100).toFixed(4)} %</td>
                <td className="num">
                  {(u.balanceCents ?? 0) > 0 ? <Badge tone="warn">{formatBs(u.balanceCents ?? 0)}</Badge> : <Badge tone="ok">{formatBs(u.balanceCents ?? 0)}</Badge>}
                </td>
                <td className="num"><button className="btn sm" onClick={() => setSelected(u)}>Ver</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {selected && <UnitDetail unit={selected} onClose={() => setSelected(null)} />}
      {creating && (
        <CreateUnit
          onClose={() => setCreating(false)}
          onDone={() => {
            setCreating(false);
            void qc.invalidateQueries({ queryKey: ['units'] });
          }}
        />
      )}
    </div>
  );
}

function CreateUnit({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ code: '', block: '', floor: '', coefficient: '' });
  const m = useMutation({
    mutationFn: () =>
      api.units.create({ code: form.code, block: form.block || null, floor: form.floor || null, coefficient: Number(form.coefficient) / 100 }),
    onSuccess: onDone,
  });
  return (
    <Modal title="Nueva unidad" onClose={onClose}>
      <form className="fstack" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <div className="form">
          <label>Código<input required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
          <label>Bloque<input value={form.block} onChange={(e) => setForm({ ...form, block: e.target.value })} /></label>
          <label>Piso<input value={form.floor} onChange={(e) => setForm({ ...form, floor: e.target.value })} /></label>
          <label>Coeficiente (%)<input required type="number" step="0.0001" value={form.coefficient} onChange={(e) => setForm({ ...form, coefficient: e.target.value })} /></label>
        </div>
        <ErrorBox error={m.error} />
        <button className="btn pri" disabled={m.isPending}>Guardar</button>
      </form>
    </Modal>
  );
}

function UnitDetail({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const qc = useQueryClient();
  const st = useQuery({ queryKey: ['statement', unit.id], queryFn: () => api.finance.statement(unit.id) });
  const [form, setForm] = useState({ email: '', fullName: '', phone: '', type: 'OWNER' });
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const add = useMutation({
    mutationFn: () => api.units.addResident(unit.id, { ...form, isPrimary: unit.residents.length === 0 }),
    onSuccess: (r) => {
      setTempPassword((r as Unit & { temporaryPassword?: string }).temporaryPassword ?? null);
      void qc.invalidateQueries({ queryKey: ['units'] });
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    add.mutate();
  };
  return (
    <Modal title={`Unidad ${unit.code}`} onClose={onClose}>
      <h3>Residentes</h3>
      <ul>
        {unit.residents.map((r) => (
          <li key={r.id}>
            {r.fullName} · {r.email} · <Badge>{r.type === 'OWNER' ? 'Propietario' : r.type === 'TENANT' ? 'Inquilino' : 'Familiar'}</Badge>
            {r.rfidTag && <span className="mute"> · RFID {r.rfidTag}</span>}
          </li>
        ))}
      </ul>
      <form className="fstack" onSubmit={submit}>
        <div className="form">
          <label>Nombre<input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></label>
          <label>Correo<input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          <label>Teléfono<input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label>
          <label>Tipo
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="OWNER">Propietario</option>
              <option value="TENANT">Inquilino</option>
              <option value="FAMILY">Familiar</option>
            </select>
          </label>
        </div>
        <ErrorBox error={add.error} />
        {tempPassword && <div className="panel">Contraseña temporal para el residente: <b>{tempPassword}</b> (compartila por un canal seguro).</div>}
        <button className="btn" disabled={add.isPending}>Vincular residente</button>
      </form>
      <h3 style={{ marginTop: '1.2rem' }}>Estado de cuenta</h3>
      {st.data && (
        <>
          <p>
            Saldo: <b>{formatBs(st.data.balanceCents)}</b> · Vencido: <b>{formatBs(st.data.overdueCents)}</b>
          </p>
          <table>
            <tbody>
              {st.data.charges.slice(0, 12).map((c) => (
                <tr key={c.id}>
                  <td>{fmtDate(c.dueDate)}</td>
                  <td>{c.description}<div className="mute">{LABELS.chargeType[c.type]}</div></td>
                  <td className="num">{formatBs(c.amountCents)}</td>
                  <td><Badge tone={c.status === 'PAID' ? 'ok' : c.status === 'PARTIAL' ? 'info' : 'warn'}>{c.status === 'PAID' ? 'Pagado' : c.status === 'PARTIAL' ? 'Parcial' : 'Pendiente'}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Modal>
  );
}
