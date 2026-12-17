import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EnergyLive, EnergyMode } from '@condominio360/shared';
import { api } from '../api';
import { useAccess } from '../lib/access';
import { PowerChart, PowerLegend } from '../components/PowerChart';
import { Chip, ErrorBox, Kpi, useToast } from '../components/ui';
import { errMsg } from '../lib/errors';
import { bs, fmt, pct } from '../lib/format';

const STATUS = { SIMULATOR: 'Simulador', CONNECTED: 'Conectado', PENDING: 'Pendiente' } as const;

/**
 * Gestión energética · EMS: `V.energia` de docs/prototipos/admin-v0.1.html.
 * Datos de /energy/live (lecturas cada 5 min del proveedor simulado + muestra actual), reglas en
 * PUT /energy/rules, corte de red en POST /energy/outage e integración de equipos en /energy/assets.
 */
export function EnergyPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const live = useQuery({ queryKey: ['energy', 'live'], queryFn: api.energy.live, refetchInterval: 15_000 });
  const assets = useQuery({ queryKey: ['energy', 'assets'], queryFn: api.energy.assets });
  const outage = useMutation({
    mutationFn: (active: boolean) => api.energy.setOutage(active),
    onSuccess: (data) => {
      qc.setQueryData(['energy', 'live'], data);
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e) => toast(errMsg(e)),
  });

  const { isManager } = useAccess();
  const e = live.data;
  const s = e?.site;
  const kw = (w: number) => w / 1000;
  const kwh = (wh: number) => wh / 1000;
  return (
    <>
      <header className="vh">
        <div>
          <h1>Gestión energética · EMS</h1>
          <p className="sub">{s ? `FV ${fmt(s.pvKwp)} kWp · BESS ${fmt(s.bessKwh)} kWh / ${fmt(s.bessKw)} kW · límite de red ${fmt(s.gridKw)} kW` : ' '}</p>
        </div>
        {e && isManager && (
          <button className={`btn ${e.outage ? 'pri' : 'warn'}`} disabled={outage.isPending} onClick={() => outage.mutate(!e.outage)}>
            {e.outage ? 'Restablecer red' : 'Simular corte de red'}
          </button>
        )}
      </header>
      <ErrorBox error={live.error} />
      <div className="kpis">
        {e && s && (
          <>
            <Kpi label="Generación solar hoy" value={fmt(kwh(e.day.pvWh), 0)} unit="kWh" note={`${pct(e.day.pvWh ? e.day.selfPvWh / e.day.pvWh : 0)} autoconsumida`} tone="sun" />
            <Kpi label="Energía propia" value={pct(ownRate(e))} note="de la demanda del día" tone="green" />
            <Kpi label="Importación de red" value={fmt(kwh(e.day.gridWh), 0)} unit="kWh" note={`Costo ${bs(e.day.gridCostCents)}`} />
            <Kpi label="Ahorro estimado" value={bs(kwh(e.day.selfPvWh) * s.gridCentsPerKwh)} note="Energía solar no comprada" tone="green" />
            <Kpi label="Emisiones evitadas" value={fmt(kwh(e.day.selfPvWh) * s.emissionFactor, 0)} unit="kg CO₂" note="Estimación con factor de ejemplo" tone="blue" />
          </>
        )}
      </div>
      <div className="grid2">
        <section className="panel">
          <div className="ph">
            <h2>Curva de potencia del día</h2>
          </div>
          <div className="fig short">{e && <PowerChart e={e} />}</div>
          {e && <PowerLegend e={e} />}
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Balance instantáneo</h2>
          </div>
          <dl className="dl">
            {e && (
              <>
                <Row a="Generación FV" b={`${fmt(kw(e.now.pvW), 1)} kW`} />
                <Row a="Consumo condominio" b={`${fmt(kw(e.now.loadW), 1)} kW`} />
                <Row a="Carga EV" b={`${fmt(kw(e.now.evW), 1)} kW`} />
                <Row a="BESS" b={e.now.bessDischargeW > 50 ? `descarga ${fmt(kw(e.now.bessDischargeW), 1)} kW` : e.now.bessChargeW > 50 ? `carga ${fmt(kw(e.now.bessChargeW), 1)} kW` : 'reposo'} />
                <Row a="Estado de carga BESS" b={pct((e.now.socPct ?? 0) / 100)} />
                <Row a="Red" b={e.outage ? 'sin servicio' : e.now.exportW > 50 ? `inyección ${fmt(kw(e.now.exportW), 1)} kW` : `importación ${fmt(kw(e.now.gridW), 1)} kW`} />
                {e.now.curtailW > 50 && <Row a="Excedente recortado" b={`${fmt(kw(e.now.curtailW), 1)} kW`} />}
                {e.outage && <Row a="Carga no crítica desconectada" b={`${fmt(kw(e.now.shedW), 1)} kW`} />}
              </>
            )}
          </dl>
          <div className="ph" style={{ marginTop: 16 }}>
            <h2>Acumulado del día</h2>
          </div>
          <dl className="dl">
            {e && (
              <>
                <Row a="Consumo total" b={`${fmt(kwh(e.day.loadWh + e.day.evWh), 0)} kWh`} />
                <Row a="Entregado a EV" b={`${fmt(kwh(e.day.evWh), 1)} kWh`} />
                <Row a="BESS cargado / descargado" b={`${fmt(kwh(e.day.bessInWh), 0)} / ${fmt(kwh(e.day.bessOutWh), 0)} kWh`} />
                <Row a="Excedente inyectado / recortado" b={`${fmt(kwh(e.day.exportWh), 0)} / ${fmt(kwh(e.day.curtailWh), 0)} kWh`} />
              </>
            )}
          </dl>
        </section>
      </div>
      <div className="grid2e">
        <section className="panel">
          <div className="ph">
            <h2>Reglas de prioridad y despacho</h2>
          </div>
          {s && <RulesForm key={JSON.stringify(s)} e={e} />}
          <p className="note">
            Orden de prioridad: 1) servicios críticos (bombas, iluminación común, seguridad); 2) consumos comunes y residenciales; 3) carga EV, ajustada en
            tiempo real al margen disponible. Ante un corte, el BESS sostiene solo las cargas críticas y se suspende la carga EV. La tarifa de red y el factor de
            emisión {fmt(s?.emissionFactor ?? 0.45, 2)} kg CO₂/kWh son parámetros de ejemplo que deben verificarse con la distribuidora y la autoridad competente.
          </p>
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Integración de equipos</h2>
            <span className="tag">{e?.source === 'huawei' ? 'Huawei' : 'Simulado'}</span>
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>Equipo</th>
                  <th>Protocolo previsto</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {assets.data?.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td>{a.protocol}</td>
                    <td>
                      <Chip kind={a.status === 'PENDING' ? 'pendiente' : 'ok'}>{STATUS[a.status]}</Chip>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">Los protocolos deben confirmarse con la documentación vigente del fabricante para cada modelo y versión de firmware.</p>
        </section>
      </div>
    </>
  );
}

const Row = ({ a, b }: { a: string; b: string }) => (
  <>
    <dt>{a}</dt>
    <dd>{b}</dd>
  </>
);

/** `dayCover` del prototipo: energía propia sobre la demanda del día. */
const ownRate = (e: EnergyLive) => {
  const dem = e.day.loadWh + e.day.evWh;
  return dem ? Math.max(0, dem - e.day.gridWh) / dem : 0;
};

/** `fEms`: reglas de prioridad y despacho → PUT /energy/rules. */
function RulesForm({ e }: { e: EnergyLive }) {
  const qc = useQueryClient();
  const toast = useToast();
  const s = e.site;
  const [f, setF] = useState({
    mode: s.mode,
    reserve: String(s.reservePct),
    grid: String(s.gridKw),
    tg: String(s.gridCentsPerKwh / 100),
    evBess: s.evFromBess,
    export: s.exportSurplus,
  });
  const save = useMutation({
    mutationFn: () =>
      api.energy.updateRules({
        mode: f.mode,
        reservePct: Math.min(90, Math.max(5, Math.round(Number(f.reserve)))),
        gridKw: Math.max(5, Number(f.grid)),
        gridCentsPerKwh: Math.round(Math.max(0, Number(f.tg)) * 100),
        evFromBess: f.evBess,
        exportSurplus: f.export,
      }),
    onSuccess: () => {
      toast('Reglas del EMS aplicadas.');
      void qc.invalidateQueries({ queryKey: ['energy'] });
    },
    onError: (err) => toast(errMsg(err)),
  });
  return (
    <form id="fEms" className="form" onSubmit={(ev) => { ev.preventDefault(); save.mutate(); }}>
      <label htmlFor="eM">Modo de operación
        <select id="eM" value={f.mode} onChange={(ev) => setF({ ...f, mode: ev.target.value as EnergyMode })}>
          <option value="solar">Autoconsumo solar</option>
          <option value="tarifa">Ahorro en punta (BESS 18–23 h)</option>
          <option value="respaldo">Respaldo (BESS ≥ 90 %)</option>
        </select>
      </label>
      <label htmlFor="eR">Reserva mínima BESS (%)
        <input id="eR" type="number" min={5} max={90} value={f.reserve} onChange={(ev) => setF({ ...f, reserve: ev.target.value })} />
      </label>
      <label htmlFor="eG">Límite de importación (kW)
        <input id="eG" type="number" min={5} value={f.grid} onChange={(ev) => setF({ ...f, grid: ev.target.value })} />
      </label>
      <label htmlFor="eTg">Tarifa de red (Bs/kWh)
        <input id="eTg" type="number" step="0.01" min={0} value={f.tg} onChange={(ev) => setF({ ...f, tg: ev.target.value })} />
      </label>
      <label className="chk">
        <input type="checkbox" checked={f.evBess} onChange={(ev) => setF({ ...f, evBess: ev.target.checked })} />
        El BESS puede alimentar cargadores EV
      </label>
      <label className="chk">
        <input type="checkbox" checked={f.export} onChange={(ev) => setF({ ...f, export: ev.target.checked })} />
        Inyectar excedentes a la red
      </label>
      <button className="btn pri" type="submit" disabled={save.isPending}>Aplicar reglas</button>
    </form>
  );
}
