import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../api';
import { Statement } from '../components/Statement';
import { ErrorBox } from '../components/ui';
import { bs, fmt } from '../lib/format';
import { occupation, ownerName } from '../lib/units';

/** Copropietarios y unidades: `V.comunidad` de docs/prototipos/admin-v0.1.html. Saldo y mora desde GET /units. */
export function UnitsPage() {
  const [q, setQ] = useState('');
  const [f, setF] = useState<'todos' | 'mora' | 'Inquilino'>('todos');
  const [sel, setSel] = useState<string | null>(null);
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.units.list() });

  const list = units.data ?? [];
  const ql = q.toLowerCase();
  const rows = list.filter(
    (u) =>
      (!ql || u.code.toLowerCase().includes(ql) || ownerName(u).toLowerCase().includes(ql)) &&
      (f === 'todos' || (f === 'mora' ? u.inMora : occupation(u) === f)),
  );
  const selected = list.find((u) => u.id === sel);

  return (
    <>
      <header className="vh">
        <div>
          <h1>Copropietarios y unidades</h1>
          <p className="sub">{list.length} unidades · coeficientes de copropiedad calculados por superficie · clic en una fila para ver el estado de cuenta</p>
        </div>
      </header>
      <section className="panel">
        <div className="form" style={{ marginBottom: 12 }}>
          <label htmlFor="uq">
            Buscar unidad o propietario
            <input id="uq" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ej. C-07 o Rojas" />
          </label>
          <label htmlFor="uf">
            Filtro
            <select id="uf" value={f} onChange={(e) => setF(e.target.value as typeof f)}>
              <option value="todos">Todas</option>
              <option value="mora">En mora</option>
              <option value="Inquilino">Con inquilino</option>
            </select>
          </label>
        </div>
        <ErrorBox error={units.error} />
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Unidad</th>
                <th>Propietario</th>
                <th>Ocupación</th>
                <th className="num">Superficie</th>
                <th className="num">Coeficiente</th>
                <th className="num">Parqueos</th>
                <th className="num">Saldo</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody id="uTab">
              {rows.map((u) => {
                const b = u.balanceCents ?? 0;
                const m = !!u.inMora;
                const open = () => setSel(u.id);
                return (
                  <tr key={u.id} className="click" tabIndex={0} onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()}>
                    <td><b>{u.code}</b></td>
                    <td>{ownerName(u)}</td>
                    <td>{occupation(u)}</td>
                    <td className="num">{u.areaM2 != null ? `${fmt(u.areaM2)} m²` : '–'}</td>
                    <td className="num">{fmt(u.coefficient * 100, 3)} %</td>
                    <td className="num">{u.parkingSpots.length}</td>
                    <td className="num">{bs(b)}</td>
                    <td>
                      <span className={`chip ${m ? 'mora' : b > 50 ? 'pendiente' : 'ok'}`}>{m ? 'En mora' : b > 50 ? 'Mes pendiente' : 'Al día'}</span>
                    </td>
                  </tr>
                );
              })}
              {units.data && rows.length === 0 && (
                <tr>
                  <td colSpan={8} className="empty">Ninguna unidad coincide con la búsqueda.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      {selected && <Statement unit={selected} onClose={() => setSel(null)} />}
    </>
  );
}
