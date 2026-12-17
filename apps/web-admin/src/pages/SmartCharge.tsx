import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { ChargeSession, Charger, ChargingPolicy, PowerAllocation } from '@condominio360/shared';
import { api } from '../api';
import { useAccess } from '../lib/access';
import { Chip, Kpi, Modal, useToast } from '../components/ui';
import { errMsg } from '../lib/errors';
import { bs, fmt, hhmm, localDate } from '../lib/format';
import { ownerName } from '../lib/units';

/** `VEH` del prototipo: capacidades aproximadas, solo para la simulación. */
const VEH = [
  { m: 'BYD Dolphin', cap: 45 },
  { m: 'BYD Yuan Plus', cap: 60 },
  { m: 'Renault Kwid E-Tech', cap: 27 },
  { m: 'BYD Seal', cap: 82 },
  { m: 'JAC E-JS4', cap: 55 },
  { m: 'BYD Dolphin Mini', cap: 38 },
];

type CardState = 'libre' | 'cargando' | 'falla';
const L: Record<CardState, string> = { libre: 'Disponible', cargando: 'Cargando', falla: 'Fuera de servicio' };
const isLive = (s: ChargeSession) => s.status === 'PENDING' || s.status === 'ACTIVE';
const DC = ['CCS2', 'GBT_DC', 'CHADEMO'];
/** `FusionCharge AC 7 kW`: tipo y potencia por conector (el modelo que informa el BootNotification varía por equipo). */
const modelOf = (c: Charger) => {
  const kw = Math.max(0, ...c.connectors.map((k) => k.maxPowerKw));
  return `FusionCharge ${c.connectors.some((k) => DC.includes(k.type)) ? 'DC' : 'AC'} ${fmt(kw, kw % 1 ? 1 : 0)} kW`;
};

/** Estado de la tarjeta: con sesión → cargando; sin conexión, con falla o deshabilitado → fuera de servicio. */
function cardState(c: Charger, s: ChargeSession | undefined): CardState {
  if (s) return 'cargando';
  if (c.status === 'FAULTED' || c.status === 'OFFLINE' || c.status === 'UNAVAILABLE') return 'falla';
  return c.connectors.some((k) => k.status === 'AVAILABLE') ? 'libre' : 'falla';
}

/** `V.ev` del prototipo admin. */
export function SmartChargePage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [startOn, setStartOn] = useState<Charger | null>(null);
  const { isManager } = useAccess();
  const chargers = useQuery({ queryKey: ['chargers'], queryFn: api.smartcharge.chargers, refetchInterval: 10_000 });
  const sessions = useQuery({ queryKey: ['sessions', 'all'], queryFn: () => api.smartcharge.sessions(), refetchInterval: 10_000 });
  const policy = useQuery({ queryKey: ['charging-policy'], queryFn: api.smartcharge.policy });
  const energy = useQuery({ queryKey: ['energy', 'live'], queryFn: api.energy.live, refetchInterval: 15_000 });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['chargers'] });
    void qc.invalidateQueries({ queryKey: ['sessions'] });
    void qc.invalidateQueries({ queryKey: ['tickets'] });
    void qc.invalidateQueries({ queryKey: ['assets'] });
  };
  const stop = useMutation({ mutationFn: (id: string) => api.smartcharge.stop(id), onSuccess: refresh, onError: (e) => toast(errMsg(e)) });
  const fail = useMutation({ mutationFn: (id: string) => api.smartcharge.reportFault(id, 'Falla reportada por el operador'), onSuccess: refresh, onError: (e) => toast(errMsg(e)) });
  const fix = useMutation({ mutationFn: (id: string) => api.smartcharge.repair(id), onSuccess: refresh, onError: (e) => toast(errMsg(e)) });

  const list = chargers.data ?? [];
  const all = sessions.data ?? [];
  const live = all.filter(isLive);
  const today = localDate();
  const done = all
    .filter((s) => s.status === 'COMPLETED' && s.endedAt && localDate(new Date(s.endedAt)) === today)
    .sort((a, b) => +new Date(b.endedAt!) - +new Date(a.endedAt!));
  const sessionOf = (c: Charger) => live.find((s) => c.connectors.some((k) => k.id === s.connectorId));
  const cards = list.map((c) => {
    const s = sessionOf(c);
    return { c, s, st: cardState(c, s) };
  });
  const p = policy.data;
  const evKw = live.reduce((t, s) => t + (s.powerW ?? 0) / 1000, 0);
  const anyFail = cards.some((x) => x.st === 'falla');

  return (
    <>
      <header className="vh">
        <div>
          <h1>Movilidad eléctrica</h1>
          <p className="sub">{list.length} cargadores Huawei FusionCharge · gestión dinámica de potencia coordinada con el EMS</p>
        </div>
      </header>
      <div className="kpis">
        <Kpi label="Vehículos cargando" value={live.length} note={`${cards.filter((x) => x.st === 'libre').length} cargadores libres`} tone="cyan" />
        <Kpi label="Potencia EV" value={fmt(evKw, 1)} unit="kW" note={`Límite ${fmt(p?.evMaxKw ?? 0)} kW`} />
        <Kpi label="Energía entregada hoy" value={fmt(done.reduce((t, s) => t + s.energyWh, 0) / 1000, 1)} unit="kWh" note={`${done.length} sesiones cerradas`} />
        <Kpi label="Ingresos EV hoy" value={bs(done.reduce((t, s) => t + s.costCents, 0))} note={`Tarifa ${bs(p?.centsPerKwh ?? 0)}/kWh`} tone="green" />
        <Kpi label="En falla" value={cards.filter((x) => x.st === 'falla').length} note="OT automática al detectarse" tone={anyFail ? 'red' : undefined} />
      </div>
      <section className="panel">
        <div className="ph">
          <h2>Cargadores</h2>
          <span className="tag">{/* `#evLim`: margen que calcula el EMS, min(límite EV, red + FV − consumo). */}
            {energy.data?.outage ? 'Corte de red: cargas suspendidas' : `Disponible para EV ahora: ${fmt((energy.data?.now.evAvailableW ?? 0) / 1000, 1)} kW`}</span>
        </div>
        <div className="chgs">
          {cards.map(({ c, s, st }) => (
            <article key={c.id} className={`chg st-${st}`}>
              <div className="chg-h">
                <b>{c.name}</b>
                <Chip kind={st}>{L[st]}</Chip>
              </div>
              <div className="mute">
                {modelOf(c)} · {c.ownerUnitCode ? `Privado de ${c.ownerUnitCode}` : 'Uso compartido'}
              </div>
              {s ? (
                <SessionBlock s={s} />
              ) : (
                <div className="empty">{c.status === 'FAULTED' ? 'Orden correctiva abierta en Mantenimiento.' : 'Sin vehículo conectado'}</div>
              )}
              <div className="acts">
                {st === 'libre' && (
                  <button className="btn sm pri" onClick={() => setStartOn(c)}>Iniciar carga</button>
                )}
                {st === 'cargando' && s && (
                  <button className="btn sm" disabled={stop.isPending} onClick={() => stop.mutate(s.id)}>Detener</button>
                )}
                {c.status !== 'FAULTED' ? (
                  <button className="btn sm warn" disabled={fail.isPending} onClick={() => fail.mutate(c.id)}>Reportar falla</button>
                ) : (
                  <button className="btn sm" disabled={fix.isPending} onClick={() => fix.mutate(c.id)}>Marcar reparado</button>
                )}
              </div>
            </article>
          ))}
        </div>
      </section>
      <div className="grid2e">
        <section className="panel">
          <div className="ph"><h2>Tarifas y políticas de uso</h2></div>
          {p && (isManager ? <PolicyForm key={`${p.centsPerKwh}-${p.evMaxKw}-${p.allocation}`} p={p} /> : <PolicyView p={p} />)}
          <p className="note">Cargadores privados: el costo se asigna a la unidad propietaria. Compartidos: a la unidad del conductor. Por debajo de 1,4 kW (6 A) la carga AC se pausa.</p>
        </section>
        <section className="panel">
          <div className="ph"><h2>Sesiones recientes</h2></div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr><th>Fin</th><th>Cargador</th><th>Unidad</th><th>Vehículo</th><th className="num">kWh</th><th className="num">Monto</th></tr>
              </thead>
              <tbody>
                {done.slice(0, 10).map((d) => (
                  <tr key={d.id}>
                    <td>{hhmm(d.endedAt!)}</td>
                    <td>{d.chargerName}</td>
                    <td>{d.unitCode ?? '–'}</td>
                    <td>{d.vehicleLabel ?? (d.vehicleKind === 'MOTO' ? 'Moto' : 'Auto')}</td>
                    <td className="num">{fmt(d.energyWh / 1000, 1)}</td>
                    <td className="num">{bs(d.costCents)}</td>
                  </tr>
                ))}
                {!done.length && (
                  <tr><td colSpan={6} className="empty">Aún no hay sesiones cerradas hoy.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <p className="note">Capacidades de batería y potencias de cargador a bordo aproximadas, solo para la simulación.</p>
      {startOn && <StartModal c={startOn} onClose={() => setStartOn(null)} onStarted={refresh} />}
    </>
  );
}

function SessionBlock({ s }: { s: ChargeSession }) {
  const soc = s.soc ?? s.startSoc ?? 0;
  const kw = (s.powerW ?? 0) / 1000;
  return (
    <>
      <div className="row">
        <span>{s.vehicleLabel ?? (s.vehicleKind === 'MOTO' ? 'Moto' : 'Auto')} · {s.unitCode ?? '–'}</span>
        <span className="num">{fmt(kw, 1)} kW</span>
      </div>
      <div className="meter" title="Batería del vehículo">
        <i style={{ width: `${Math.min(100, soc)}%` }} />
        <em style={{ left: `${Math.min(100, s.targetSoc)}%` }} />
      </div>
      <div className="row mute">
        <span>Batería {fmt(soc)}% → {fmt(s.targetSoc)}%</span>
        <span className="num">{fmt(s.energyWh / 1000, 1)} kWh · {bs(s.costCents)}</span>
      </div>
      {s.status === 'ACTIVE' && kw === 0 ? (
        <div className="wn">En pausa: límite de potencia del condominio</div>
      ) : s.priority === 2 ? (
        <div className="wn">Prioridad alta (flota)</div>
      ) : null}
    </>
  );
}

/** `fEvPol`: tarifa EV, límite total EV y asignación de potencia. */
function PolicyForm({ p }: { p: ChargingPolicy }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ tev: String(p.centsPerKwh / 100), evMax: String(p.evMaxKw), alloc: p.allocation });
  const save = useMutation({
    mutationFn: () =>
      api.smartcharge.updatePolicy({
        centsPerKwh: Math.round(Math.max(0, Number(f.tev)) * 100),
        evMaxKw: Math.max(0, Number(f.evMax)),
        allocation: f.alloc,
      }),
    onSuccess: () => {
      toast('Políticas de carga aplicadas.');
      void qc.invalidateQueries({ queryKey: ['charging-policy'] });
      void qc.invalidateQueries({ queryKey: ['tariff'] });
    },
    onError: (e) => toast(errMsg(e)),
  });
  return (
    <form className="form" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <label htmlFor="pT">Tarifa EV (Bs/kWh)
        <input id="pT" type="number" step="0.05" min={0} value={f.tev} onChange={(e) => setF({ ...f, tev: e.target.value })} />
      </label>
      <label htmlFor="pL">Límite total EV (kW)
        <input id="pL" type="number" step="1" min={0} value={f.evMax} onChange={(e) => setF({ ...f, evMax: e.target.value })} />
      </label>
      <label htmlFor="pA">Asignación de potencia
        <select id="pA" value={f.alloc} onChange={(e) => setF({ ...f, alloc: e.target.value as PowerAllocation })}>
          <option value="PRIORITY">Por prioridad y orden de llegada</option>
          <option value="EQUAL">Reparto equitativo</option>
        </select>
      </label>
      <button className="btn pri" type="submit" disabled={save.isPending}>Aplicar</button>
    </form>
  );
}

/** Vista de sólo lectura de las políticas para quien no las administra (técnico). */
function PolicyView({ p }: { p: ChargingPolicy }) {
  return (
    <table>
      <tbody>
        <tr><td>Tarifa EV</td><td className="num">Bs {fmt(p.centsPerKwh / 100, 2)}/kWh</td></tr>
        <tr><td>Límite total EV</td><td className="num">{fmt(p.evMaxKw)} kW</td></tr>
        <tr><td>Asignación de potencia</td><td className="num">{p.allocation === 'EQUAL' ? 'Reparto equitativo' : 'Por prioridad y orden de llegada'}</td></tr>
      </tbody>
    </table>
  );
}

/** `evStart` → `fEvStart`: inicio asistido (RemoteStartTransaction). */
function StartModal({ c, onClose, onStarted }: { c: Charger; onClose: () => void; onStarted: () => void }) {
  const toast = useToast();
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.units.list() });
  const privado = !!c.ownerUnitId;
  const [f, setF] = useState({ unit: c.ownerUnitId ?? '', veh: '0', soc: '25', target: '85', prio: '1' });
  useEffect(() => {
    if (!f.unit && units.data?.length) setF((x) => ({ ...x, unit: units.data[0].id }));
  }, [units.data, f.unit]);
  const m = useMutation({
    mutationFn: () => {
      const v = VEH[Number(f.veh)];
      const k = c.connectors.find((x) => x.status === 'AVAILABLE');
      if (!k) throw new Error('El cargador ya no está disponible.');
      return api.smartcharge.startAssisted({
        connectorId: k.id,
        unitId: privado ? c.ownerUnitId! : f.unit,
        vehicleLabel: v.m,
        batteryKwh: v.cap,
        startSoc: Math.min(95, Math.max(1, Number(f.soc))),
        targetSoc: Math.min(100, Math.max(10, Number(f.target))),
        priority: Number(f.prio),
      });
    },
    onSuccess: () => { onStarted(); onClose(); },
    onError: (e) => toast(errMsg(e)),
  });
  const submit = () => {
    const soc = Math.min(95, Math.max(1, Number(f.soc)));
    const tg = Math.min(100, Math.max(10, Number(f.target)));
    if (tg <= soc) return toast('El objetivo debe superar la batería inicial.');
    m.mutate();
  };
  return (
    <Modal title={`Iniciar carga en ${c.name}`} onClose={onClose}>
      <form className="form" onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <label htmlFor="sU">Unidad{privado ? ' (cargador privado)' : ''}
          <select id="sU" disabled={privado} value={f.unit} onChange={(e) => setF({ ...f, unit: e.target.value })}>
            {(units.data ?? []).map((u) => (
              <option key={u.id} value={u.id}>{u.code} · {ownerName(u)}</option>
            ))}
          </select>
        </label>
        <label htmlFor="sV">Vehículo
          <select id="sV" value={f.veh} onChange={(e) => setF({ ...f, veh: e.target.value })}>
            {VEH.map((v, i) => <option key={v.m} value={i}>{v.m} · {v.cap} kWh</option>)}
          </select>
        </label>
        <label htmlFor="sS">Batería inicial (%)
          <input id="sS" type="number" min={1} max={95} value={f.soc} onChange={(e) => setF({ ...f, soc: e.target.value })} />
        </label>
        <label htmlFor="sT">Objetivo (%)
          <input id="sT" type="number" min={10} max={100} value={f.target} onChange={(e) => setF({ ...f, target: e.target.value })} />
        </label>
        <label htmlFor="sP">Prioridad
          <select id="sP" value={f.prio} onChange={(e) => setF({ ...f, prio: e.target.value })}>
            <option value="1">Residente</option>
            <option value="2">Alta (flota o urgencia)</option>
            <option value="0">Visitante</option>
          </select>
        </label>
        <button className="btn pri" type="submit" disabled={m.isPending}>Autorizar e iniciar</button>
      </form>
      <p className="note">La autorización envía RemoteStartTransaction (OCPP) al cargador.</p>
    </Modal>
  );
}
