import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CommonArea } from '@condominio360/shared';
import { api } from '../api';
import { ErrorBox, useToast } from '../components/ui';
import { bs, hhmm, localDate } from '../lib/format';
import { unitLabel } from '../lib/units';

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error');
/** Fecha local AAAA-MM-DD sumando días (`dateStr(off)` del prototipo). */
const dateStr = (off = 0) => localDate(new Date(Date.now() + off * 86_400_000));

/** Inicio y fin de un turno "HH:MM–HH:MM" en hora de Bolivia; un fin 00:00 es la medianoche siguiente. */
function slotRange(date: string, slot: string) {
  const startsAt = new Date(`${date}T${slot.slice(0, 5)}:00-04:00`);
  let endsAt = new Date(`${date}T${slot.slice(6)}:00-04:00`);
  if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86_400_000);
  return { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
}

/**
 * Áreas comunes y reservas: `V.reservas` de docs/prototipos/admin-v0.1.html.
 * La administración reserva a nombre de una unidad; la tarifa se carga al estado de cuenta.
 */
export function ReservationsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const areasQ = useQuery({ queryKey: ['areas'], queryFn: api.reservations.areas });
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.units.list() });
  const res = useQuery({
    queryKey: ['reservations', 'upcoming'],
    queryFn: () => api.reservations.list({ from: new Date().toISOString() }),
  });
  const areas = useMemo(() => (areasQ.data ?? []).filter((a) => a.active), [areasQ.data]);
  const byId = useMemo(() => new Map<string, CommonArea>(areas.map((a) => [a.id, a])), [areas]);

  const [areaId, setAreaId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [date, setDate] = useState(dateStr(1));
  const [slot, setSlot] = useState('');
  const area = byId.get(areaId) ?? areas[0];
  useEffect(() => {
    if (area && !area.slots.includes(slot)) setSlot(area.slots[0] ?? '');
  }, [area, slot]);
  useEffect(() => {
    if (!unitId && units.data?.length) setUnitId(units.data[0].id);
  }, [units.data, unitId]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['reservations'] });
    void qc.invalidateQueries({ queryKey: ['units'] });
    void qc.invalidateQueries({ queryKey: ['finance'] });
  };
  const create = useMutation({
    mutationFn: () => api.reservations.create({ commonAreaId: area!.id, unitId, ...slotRange(date, slot) }),
    onSuccess: (r) => {
      toast(`Reserva confirmada${area!.priceCents ? ` y cargada a ${r.unitCode}` : ''}.`);
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api.reservations.cancel(id),
    onSuccess: (r) => {
      toast(r.penaltyCents ? 'Reserva cancelada con penalización del 50 %.' : 'Reserva cancelada.');
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!area || !slot || !unitId) return;
    if (date < dateStr()) return toast('La fecha ya pasó.');
    create.mutate();
  };

  const upcoming = (res.data ?? []).filter((r) => r.status === 'PENDING' || r.status === 'APPROVED');

  return (
    <>
      <header className="vh">
        <div>
          <h1>Áreas comunes y reservas</h1>
          <p className="sub">Cupos, turnos, garantías y penalizaciones configurables por área. El costo se carga al estado de cuenta de la unidad.</p>
        </div>
      </header>
      <ErrorBox error={areasQ.error ?? units.error ?? res.error} />
      <div className="grid2e">
        <section className="panel">
          <div className="ph">
            <h2>Nueva reserva</h2>
          </div>
          <form id="fRes" className="form" onSubmit={submit}>
            <label htmlFor="rA">
              Área
              <select id="rA" name="area" value={area?.id ?? ''} onChange={(e) => setAreaId(e.target.value)}>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="rU">
              Unidad
              <select id="rU" name="unit" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                {units.data?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {unitLabel(u)}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="rD">
              Fecha
              <input id="rD" name="date" type="date" min={dateStr()} value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label htmlFor="rS">
              Turno
              <select id="rS" name="slot" value={slot} onChange={(e) => setSlot(e.target.value)}>
                {area?.slots.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button className="btn pri" type="submit" disabled={create.isPending}>
              Reservar
            </button>
          </form>
          <p className="note" id="rMsg">
            {area?.rules}
          </p>
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Reglamento por área</h2>
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>Área</th>
                  <th className="num">Cupo/turno</th>
                  <th className="num">Tarifa</th>
                  <th className="num">Garantía</th>
                </tr>
              </thead>
              <tbody>
                {areas.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td className="num">{a.maxPerSlot}</td>
                    <td className="num">{a.priceCents ? bs(a.priceCents) : 'Sin costo'}</td>
                    <td className="num">{a.depositCents ? bs(a.depositCents) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">Cancelación con menos de 24 h: penalización del 50 % de la tarifa.</p>
        </section>
      </div>
      <section className="panel">
        <div className="ph">
          <h2>Próximas reservas</h2>
        </div>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Turno</th>
                <th>Área</th>
                <th>Unidad</th>
                <th className="num">Tarifa</th>
                <th className="num">Garantía</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {upcoming.map((r) => {
                const a = byId.get(r.commonAreaId);
                return (
                  <tr key={r.id}>
                    <td>{localDate(new Date(r.startsAt))}</td>
                    <td>
                      {hhmm(r.startsAt)}–{hhmm(r.endsAt)}
                    </td>
                    <td>{r.commonAreaName}</td>
                    <td>{r.unitCode}</td>
                    <td className="num">{a?.priceCents ? bs(a.priceCents) : '–'}</td>
                    <td className="num">{a?.depositCents ? bs(a.depositCents) : '–'}</td>
                    <td>
                      <button className="btn sm warn" onClick={() => cancel.mutate(r.id)} disabled={cancel.isPending}>
                        Cancelar
                      </button>
                    </td>
                  </tr>
                );
              })}
              {res.data && upcoming.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty">Sin reservas.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
