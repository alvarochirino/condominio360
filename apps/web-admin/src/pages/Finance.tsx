import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LABELS } from '@condominio360/shared';
import { api } from '../api';
import { ErrorBox, Kpi, useToast } from '../components/ui';
import { bs, localDate, pct, perLabel } from '../lib/format';

const LAB = { expensa: 'Expensas ordinarias', extra: 'Cuotas extraordinarias', ev: 'Energía EV', reserva: 'Reservas' } as const;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error');

/**
 * Expensas y pagos: `V.finanzas` de docs/prototipos/admin-v0.1.html.
 * Agregados del período activo desde GET /finance/summary; emisión, cuota extraordinaria y conciliación contra la API.
 */
export function FinancePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const sum = useQuery({ queryKey: ['finance', 'summary'], queryFn: api.finance.summary });
  const s = sum.data;
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['finance'] });
    void qc.invalidateQueries({ queryKey: ['units'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const [bud, setBud] = useState('');
  const [concept, setConcept] = useState('Impermeabilización de cubierta del salón');
  const [total, setTotal] = useState('18000');
  useEffect(() => {
    if (s && bud === '') setBud(String(Math.round(s.budgetCents / 100)));
  }, [s, bud]);

  const emit = useMutation({
    mutationFn: () => api.finance.emitMonthly(s!.nextPeriod, Math.round(Number(bud) * 100)),
    onSuccess: (r) => {
      if (r.created === 0) return toast('Ese período ya fue emitido.');
      toast(`Expensas de ${perLabel(s!.nextPeriod)} emitidas y notificadas a ${r.created} unidades.`);
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const extra = useMutation({
    mutationFn: () => api.finance.extraordinary({ concept: concept.trim(), totalCents: Math.round(Number(total) * 100) }),
    onSuccess: () => {
      toast('Cuota extraordinaria prorrateada.');
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const conc = useMutation({
    mutationFn: async () => {
      const pending = await api.finance.payments({ status: 'PENDING' });
      return api.finance.reconcile(pending.map((p) => p.id));
    },
    onSuccess: (r) => {
      toast(`${r.reconciled} pagos conciliados.`);
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });

  if (!s) return <ErrorBox error={sum.error} />;
  const r = s.emittedCents ? Math.min(1, s.collectedCents / s.emittedCents) : 0;
  const by = s.byConcept;
  const mx = Math.max(1, ...Object.values(by));
  const onEmit = (e: FormEvent) => {
    e.preventDefault();
    if (Number(bud) > 0) emit.mutate();
  };
  const onExtra = (e: FormEvent) => {
    e.preventDefault();
    if (Number(total) > 0 && concept.trim()) extra.mutate();
  };

  return (
    <>
      <header className="vh">
        <div>
          <h1>Expensas y pagos · {perLabel(s.period)}</h1>
          <p className="sub">Una sola cuenta corriente por unidad: expensas, energía EV y reservas se cargan al mismo libro.</p>
        </div>
      </header>
      <div className="kpis">
        <Kpi label="Emitido del período" value={bs(s.emittedCents)} note="Expensas y cuotas" />
        <Kpi label="Cobrado del período" value={bs(s.collectedCents)} note={`${pct(r)} de cobranza`} tone="green" />
        <Kpi label="Saldo por cobrar" value={bs(s.receivableCents)} note={`${s.unitsWithBalance} unidades con saldo`} />
        <Kpi label="Unidades en mora" value={s.unitsInMora} note="Deuda de períodos anteriores" tone="red" />
        <Kpi label="Pagos por conciliar" value={s.pendingPayments} note="Contra extracto bancario" />
      </div>
      <div className="grid2e">
        <section className="panel">
          <div className="ph">
            <h2>Emitir expensas de {perLabel(s.nextPeriod)}</h2>
          </div>
          <form id="fExp" className="form" onSubmit={onEmit}>
            <label htmlFor="eBud">
              Presupuesto mensual (Bs)
              <input id="eBud" name="bud" type="number" min="1" step="1" value={bud} onChange={(e) => setBud(e.target.value)} required />
            </label>
            <button className="btn pri" type="submit" disabled={emit.isPending}>
              Emitir a {s.units} unidades
            </button>
          </form>
          <p className="note">Prorrateo por coeficiente de copropiedad. Al emitir, el período activo pasa a {perLabel(s.nextPeriod)}.</p>
          <div className="ph" style={{ marginTop: 18 }}>
            <h2>Cuota extraordinaria</h2>
          </div>
          <form id="fExtra" className="form" onSubmit={onExtra}>
            <label htmlFor="xC">
              Concepto
              <input id="xC" name="c" value={concept} onChange={(e) => setConcept(e.target.value)} required />
            </label>
            <label htmlFor="xM">
              Monto total (Bs)
              <input id="xM" name="m" type="number" min="1" value={total} onChange={(e) => setTotal(e.target.value)} required />
            </label>
            <button className="btn" type="submit" disabled={extra.isPending}>
              Prorratear
            </button>
          </form>
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Cargos del período por concepto</h2>
            <button className="btn sm" onClick={() => conc.mutate()} disabled={conc.isPending}>
              Conciliar {s.pendingPayments} pagos
            </button>
          </div>
          <div className="bars">
            {(Object.keys(by) as (keyof typeof by)[]).map((k) => (
              <div className="bar" key={k}>
                <span>{LAB[k]}</span>
                <div className="tr">
                  <i style={{ width: `${(by[k] / mx) * 100}%` }} />
                </div>
                <span className="num">{bs(by[k])}</span>
              </div>
            ))}
          </div>
          <p className="note">La conciliación simulada empareja pagos QR y transferencias con el extracto por monto, fecha y referencia.</p>
        </section>
      </div>
      <section className="panel">
        <div className="ph">
          <h2>Últimos movimientos</h2>
        </div>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Unidad</th>
                <th>Concepto</th>
                <th>Medio</th>
                <th className="num">Monto</th>
                <th>Conciliación</th>
              </tr>
            </thead>
            <tbody>
              {s.movements.map((l) => (
                <tr key={l.id}>
                  <td>{localDate(new Date(l.date))}</td>
                  <td>{l.unitCode}</td>
                  <td>{l.description}</td>
                  <td>{l.method ? LABELS.paymentMethod[l.method] : ''}</td>
                  <td className="num">{bs(l.amountCents)}</td>
                  <td>
                    {l.kind === 'payment' && (
                      <span className={`chip ${l.paymentStatus === 'CONFIRMED' ? 'ok' : 'pendiente'}`}>
                        {l.paymentStatus === 'CONFIRMED' ? 'Conciliado' : 'Pendiente'}
                      </span>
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
