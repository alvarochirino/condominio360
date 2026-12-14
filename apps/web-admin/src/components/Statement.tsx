import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LABELS, type PaymentMethod, type Unit } from '@condominio360/shared';
import { api } from '../api';
import { bs, fmt, localDate } from '../lib/format';
import { occupation, ownerName } from '../lib/units';
import { ErrorBox, Modal, useToast } from './ui';

/** Medios de pago del formulario (METH del prototipo, en su orden). */
const METH: PaymentMethod[] = ['QR', 'TRANSFER', 'CARD', 'EWALLET'];

/**
 * `openStatement(uid)` del prototipo admin: libro de la unidad con saldo corrido y `fPay` para registrar un pago.
 * Los pagos informados y todavía no conciliados figuran en el libro (como en el prototipo); los rechazados no.
 */
export function Statement({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const st = useQuery({ queryKey: ['statement', unit.id], queryFn: () => api.finance.statement(unit.id) });

  let run = 0;
  const rows = st.data
    ? [
        ...st.data.charges.map((c) => ({ key: c.id, at: c.createdAt, desc: c.description, method: null, amt: c.amountCents })),
        ...st.data.payments
          .filter((p) => p.status !== 'REJECTED')
          .map((p) => ({ key: p.id, at: p.paidAt, desc: p.reference ?? 'Pago registrado', method: LABELS.paymentMethod[p.method], amt: -p.amountCents })),
      ]
        .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
        .map((l) => ({ ...l, run: (run += l.amt) }))
    : [];

  return (
    <Modal
      title={`Estado de cuenta · ${unit.code}`}
      sub={`${ownerName(unit)} · ${occupation(unit)} · coeficiente ${fmt(unit.coefficient * 100, 3)} %`}
      onClose={onClose}
    >
      <ErrorBox error={st.error} />
      <div className="scroll">
        <table className="stack">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Concepto</th>
              <th className="num">Cargo</th>
              <th className="num">Abono</th>
              <th className="num">Saldo</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((l) => (
              <tr key={l.key}>
                <td>{localDate(new Date(l.at))}</td>
                <td>
                  {l.desc}
                  {l.method && <span className="mute"> · {l.method}</span>}
                </td>
                <td className="num">{l.amt > 0 ? bs(l.amt) : ''}</td>
                <td className="num">{l.amt < 0 ? bs(-l.amt) : ''}</td>
                <td className="num">{bs(l.run)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {st.data && (
        <PayForm
          key={run}
          unit={unit}
          suggested={Math.max(0, run)}
          onDone={(amount) => {
            toast(`Pago de ${bs(amount)} registrado. Comprobante emitido a ${unit.code}.`);
            void qc.invalidateQueries({ queryKey: ['statement', unit.id] });
            void qc.invalidateQueries({ queryKey: ['units'] });
            void qc.invalidateQueries({ queryKey: ['finance'] });
          }}
        />
      )}
      <p className="note">Los pagos con tarjeta se procesan mediante un proveedor autorizado; la plataforma no almacena datos de tarjetas.</p>
    </Modal>
  );
}

function PayForm({ unit, suggested, onDone }: { unit: Unit; suggested: number; onDone: (amountCents: number) => void }) {
  const toast = useToast();
  const [amt, setAmt] = useState((suggested / 100).toFixed(2));
  const [method, setMethod] = useState<PaymentMethod>('QR');
  const m = useMutation({
    mutationFn: (amountCents: number) => api.finance.createPayment({ unitId: unit.id, amountCents, method }),
    onSuccess: (p) => onDone(p.amountCents),
    onError: (e) => toast(e instanceof Error ? e.message : 'No se pudo registrar el pago'),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const cents = Math.round(Number(amt) * 100);
    if (!(cents > 0)) return;
    m.mutate(cents);
  };
  return (
    <form id="fPay" className="form" style={{ marginTop: 16 }} onSubmit={submit}>
      <label htmlFor="pAmt">
        Monto a registrar (Bs)
        <input id="pAmt" name="amt" type="number" step="0.01" min="0.01" value={amt} onChange={(e) => setAmt(e.target.value)} required />
      </label>
      <label htmlFor="pMet">
        Medio de pago
        <select id="pMet" name="method" value={method} onChange={(e) => setMethod(e.target.value as PaymentMethod)}>
          {METH.map((k) => (
            <option key={k} value={k}>
              {LABELS.paymentMethod[k]}
            </option>
          ))}
        </select>
      </label>
      <button className="btn pri" type="submit" disabled={m.isPending}>
        Registrar pago
      </button>
    </form>
  );
}
