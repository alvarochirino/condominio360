import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, LABELS } from '@condominio360/shared';
import { api } from '../api';
import { Badge, Empty, ErrorBox, fmtDate, fmtDateTime, Modal, parseBs } from '../components/ui';

export function FinancePage() {
  const qc = useQueryClient();
  const [tab, setTab] = useState<'pending' | 'payments' | 'charges'>('pending');
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));
  const [cash, setCash] = useState(false);
  const invalidate = () => ['payments', 'charges', 'units', 'dashboard'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));

  const pending = useQuery({ queryKey: ['payments', 'PENDING'], queryFn: () => api.finance.payments({ status: 'PENDING' }) });
  const payments = useQuery({ queryKey: ['payments', 'all'], queryFn: () => api.finance.payments(), enabled: tab === 'payments' });
  const charges = useQuery({ queryKey: ['charges', period], queryFn: () => api.finance.charges({ period }), enabled: tab === 'charges' });

  const emit = useMutation({ mutationFn: () => api.finance.emitMonthly(period), onSuccess: invalidate });
  const confirm = useMutation({ mutationFn: (id: string) => api.finance.confirmPayment(id), onSuccess: invalidate });
  const reject = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => api.finance.rejectPayment(id, reason),
    onSuccess: invalidate,
  });

  return (
    <div className="vgrid" style={{ gap: '1.2rem' }}>
      <div className="panel">
        <h2>Emisión de expensas</h2>
        <div className="acts" style={{ alignItems: 'end' }}>
          <label style={{ width: 180 }}>Periodo<input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} /></label>
          <button className="btn pri" onClick={() => emit.mutate()} disabled={emit.isPending}>Emitir expensas del periodo</button>
          <button className="btn" onClick={() => setCash(true)}>Registrar pago en caja</button>
        </div>
        {emit.data && <p className="mute">Emitidas: {emit.data.created} · Omitidas (ya existían o coeficiente 0): {emit.data.skipped}</p>}
        <ErrorBox error={emit.error} />
        <p className="mute">La expensa de cada unidad = presupuesto mensual × coeficiente. Configurá el presupuesto en Configuración.</p>
      </div>

      <div className="panel">
        <div className="acts" style={{ marginBottom: '0.8rem' }}>
          <button className={tab === 'pending' ? 'btn pri' : 'btn'} onClick={() => setTab('pending')}>Por confirmar ({pending.data?.length ?? 0})</button>
          <button className={tab === 'payments' ? 'btn pri' : 'btn'} onClick={() => setTab('payments')}>Todos los pagos</button>
          <button className={tab === 'charges' ? 'btn pri' : 'btn'} onClick={() => setTab('charges')}>Cargos del periodo</button>
        </div>
        <ErrorBox error={confirm.error ?? reject.error} />

        {tab === 'pending' &&
          (pending.data?.length ? (
            <table>
              <thead><tr><th>Fecha</th><th>Unidad</th><th>Método</th><th>Referencia</th><th className="num">Importe</th><th /></tr></thead>
              <tbody>
                {pending.data.map((p) => (
                  <tr key={p.id}>
                    <td>{fmtDateTime(p.paidAt)}</td>
                    <td><b>{p.unitCode}</b><div className="mute">{p.createdByName}</div></td>
                    <td>{p.method}</td>
                    <td>{p.reference ?? '—'} {p.receiptUrl && <a href={p.receiptUrl} target="_blank" rel="noreferrer">comprobante</a>}</td>
                    <td className="num">{formatBs(p.amountCents)}</td>
                    <td className="num acts" style={{ justifyContent: 'flex-end' }}>
                      <button className="btn sm pri" onClick={() => confirm.mutate(p.id)}>Confirmar</button>
                      <button
                        className="btn sm warn"
                        onClick={() => {
                          const reason = prompt('Motivo de la observación');
                          if (reason) reject.mutate({ id: p.id, reason });
                        }}
                      >
                        Observar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <Empty>No hay pagos pendientes de confirmación.</Empty>
          ))}

        {tab === 'payments' && (
          <table>
            <thead><tr><th>Fecha</th><th>Unidad</th><th>Método</th><th>Estado</th><th className="num">Importe</th></tr></thead>
            <tbody>
              {payments.data?.map((p) => (
                <tr key={p.id}>
                  <td>{fmtDateTime(p.paidAt)}</td>
                  <td>{p.unitCode}</td>
                  <td>{p.method}</td>
                  <td><Badge tone={p.status === 'CONFIRMED' ? 'ok' : p.status === 'REJECTED' ? 'err' : 'warn'}>{LABELS.paymentStatus[p.status]}</Badge></td>
                  <td className="num">{formatBs(p.amountCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === 'charges' && (
          <table>
            <thead><tr><th>Unidad</th><th>Concepto</th><th>Vence</th><th>Estado</th><th className="num">Importe</th><th className="num">Pagado</th></tr></thead>
            <tbody>
              {charges.data?.map((c) => (
                <tr key={c.id}>
                  <td>{c.unitCode}</td>
                  <td>{c.description}<div className="mute">{LABELS.chargeType[c.type]}</div></td>
                  <td>{fmtDate(c.dueDate)}</td>
                  <td><Badge tone={c.status === 'PAID' ? 'ok' : 'warn'}>{c.status}</Badge></td>
                  <td className="num">{formatBs(c.amountCents)}</td>
                  <td className="num">{formatBs(c.paidCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {cash && <CashPayment onClose={() => setCash(false)} onDone={() => { setCash(false); invalidate(); }} />}
    </div>
  );
}

function CashPayment({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const units = useQuery({ queryKey: ['units', ''], queryFn: () => api.units.list() });
  const [unitId, setUnitId] = useState('');
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('CASH');
  const [reference, setReference] = useState('');
  const m = useMutation({
    mutationFn: () => api.finance.createPayment({ unitId, amountCents: parseBs(amount), method, reference: reference || undefined }),
    onSuccess: onDone,
  });
  return (
    <Modal title="Registrar pago en caja" onClose={onClose}>
      <form className="fstack" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <label>Unidad
          <select required value={unitId} onChange={(e) => setUnitId(e.target.value)}>
            <option value="">Elegí…</option>
            {units.data?.map((u) => <option key={u.id} value={u.id}>{u.code} · saldo {formatBs(u.balanceCents ?? 0)}</option>)}
          </select>
        </label>
        <div className="form">
          <label>Importe (Bs)<input required value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="200,00" /></label>
          <label>Método
            <select value={method} onChange={(e) => setMethod(e.target.value)}>
              <option value="CASH">Efectivo</option>
              <option value="CARD">Tarjeta</option>
              <option value="TRANSFER">Transferencia</option>
              <option value="QR">QR</option>
            </select>
          </label>
          <label>Referencia<input value={reference} onChange={(e) => setReference(e.target.value)} /></label>
        </div>
        <ErrorBox error={m.error} />
        <button className="btn pri" disabled={m.isPending}>Registrar</button>
      </form>
    </Modal>
  );
}
