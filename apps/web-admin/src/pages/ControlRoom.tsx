import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { packageLabel } from '@condominio360/shared';
import { api } from '../api';
import { useAccess } from '../lib/access';
import { useAuth } from '../auth';
import { PowerChart, PowerLegend } from '../components/PowerChart';
import { PowerFlow } from '../components/PowerFlow';
import { ErrorBox, Kpi } from '../components/ui';
import { currentPeriod, fmt, hhmm, pct, perLabel } from '../lib/format';

const MODE = { solar: 'Modo autoconsumo solar', tarifa: 'Modo ahorro en punta', respaldo: 'Modo respaldo' } as const;

/**
 * Control Room: `V.control` de docs/prototipos/admin-v0.1.html.
 * KPI y cobranza desde /dashboard/summary, novedades desde /dashboard/feed (auditoría + avisos al personal
 * + sesiones EV) y flujo/curva desde /energy/live (EV real; FV, BESS y red simulados hasta la fase 4).
 */
export function ControlRoomPage() {
  const { membership } = useAuth();
  const { canSee } = useAccess();
  const summary = useQuery({ queryKey: ['dashboard', 'summary'], queryFn: api.dashboard.summary, refetchInterval: 30_000 });
  const feed = useQuery({ queryKey: ['dashboard', 'feed'], queryFn: api.dashboard.feed, refetchInterval: 15_000 });
  const energy = useQuery({ queryKey: ['energy', 'live'], queryFn: api.energy.live, refetchInterval: 15_000 });
  const condo = useQuery({ queryKey: ['condominium'], queryFn: api.condominiums.current });

  const s = summary.data;
  const e = energy.data;
  const per = currentPeriod();
  const rate = s && s.monthBilledCents > 0 ? Math.min(1, s.monthCollectedCents / s.monthBilledCents) : 0;
  const mora = s?.overdueUnits ?? 0;
  const en = !!e?.hasSolar;
  const dem = e ? e.day.loadWh + e.day.evWh : 0;
  const cover = e && dem ? Math.max(0, dem - e.day.gridWh) / dem : 0;
  const kw = (w: number) => w / 1000;
  const modules = membership?.modules ?? [];

  const title = en
    ? `Hoy la energía propia cubre ${pct(cover)} de la demanda`
    : `Cobranza de ${perLabel(per)}: ${pct(rate)} · ${mora} ${mora === 1 ? 'unidad' : 'unidades'} en mora`;
  const sub = [membership?.condominiumName, condo.data?.address, s ? `${s.units} unidades` : null, packageLabel(modules)].filter(Boolean).join(' · ');

  return (
    <>
      <header className="vh">
        <div>
          <h1>{s && e ? title : ' '}</h1>
          <p className="sub">{sub}</p>
        </div>
      </header>
      <ErrorBox error={summary.error ?? energy.error} />
      <div className="kpis">
        {e && s && (
          <>
            {en && <Kpi label="Solar ahora" value={fmt(kw(e.now.pvW), 1)} unit="kW" note={`${fmt(e.day.pvWh / 1000, 0)} kWh hoy`} tone="sun" />}
            <Kpi label="Consumo condominio" value={fmt(kw(e.now.loadW), 1)} unit="kW" note={e.outage ? 'Corte de red: solo cargas críticas' : `${fmt(e.day.loadWh / 1000, 0)} kWh hoy`} tone="green" />
            {e.hasEv && <Kpi label="Carga EV" value={fmt(kw(e.now.evW), 1)} unit="kW" note={`${e.now.evSessions} vehículos · ${s.smartCharge?.chargersFaulted ?? 0} en falla`} tone="cyan" />}
            {e.hasBess && (
              <Kpi
                label="BESS"
                value={pct((e.now.socPct ?? 0) / 100)}
                note={e.now.bessDischargeW > 50 ? `Descargando ${fmt(kw(e.now.bessDischargeW), 1)} kW` : e.now.bessChargeW > 50 ? `Cargando ${fmt(kw(e.now.bessChargeW), 1)} kW` : 'En reposo'}
                tone="blue"
              />
            )}
            <Kpi label="Red eléctrica" value={e.outage ? 'Corte' : fmt(kw(e.now.gridW), 1)} unit={e.outage ? undefined : 'kW'} note={`Límite contratado ${fmt(e.gridLimitW / 1000)} kW`} tone={e.outage ? 'red' : undefined} />
            <Kpi label={`Cobranza ${perLabel(per)}`} value={pct(rate)} note={`${mora} en mora · ${s.openTickets} OT abiertas`} />
          </>
        )}
      </div>
      <div className="grid2">
        <section className="panel">
          <div className="ph">
            <h2>Flujo de potencia en tiempo real</h2>
            <span className="tag">{e ? (en ? MODE[e.mode] : 'Sin módulo de energía') : ''}</span>
          </div>
          <div className="fig">{e && <PowerFlow e={e} />}</div>
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Novedades del día</h2>
            {canSee('/mantenimiento') && (
              <Link to="/mantenimiento" className="tag">
                Órdenes de trabajo
              </Link>
            )}
          </div>
          <ul className="feed" id="cFeed">
            {feed.data && feed.data.length > 0 ? (
              feed.data.slice(0, 9).map((f, i) => (
                <li key={`${f.at}-${i}`}>
                  <time>{hhmm(f.at)}</time>
                  <span>
                    <span className={`dot d-${f.type}`} />
                    {f.msg}
                  </span>
                </li>
              ))
            ) : (
              <li>
                <span />
                <span className="mute">Sin novedades todavía.</span>
              </li>
            )}
          </ul>
        </section>
      </div>
      <section className="panel">
        <div className="ph">
          <h2>Curva de potencia · {e?.date ?? ''}</h2>
          <span className="tag">Muestras cada 15 min</span>
        </div>
        <div className="fig short">{e && <PowerChart e={e} />}</div>
        {e && <PowerLegend e={e} />}
      </section>
    </>
  );
}
