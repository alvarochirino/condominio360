import { useQuery } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { LABELS, type CondominiumAnalytics, type TicketPriority, type TicketStatus } from '@condominio360/shared';
import { api } from '../api';
import { useLayout } from '../components/Layout';
import { ErrorBox } from '../components/ui';
import { CONTEXT, Columns, DataTable, Donut, HBars, RingStat, SERIES } from '../components/charts';
import { bs, fmt, hhmm, localDate, pct, perLabel } from '../lib/format';

type Rows = [string, ReactNode][];

/**
 * Indicadores: `V.analytics` de docs/prototipos/admin-v0.1.html. Todo sale de GET /analytics/condominium
 * (libro contable, EMS y registros operativos); la comparación corporativa de GET /analytics/organization.
 */
export function AnalyticsPage() {
  const { corpView } = useLayout();
  const q = useQuery({ queryKey: ['analytics', 'condominium'], queryFn: api.analytics.condominium });
  const org = useQuery({ queryKey: ['analytics', 'organization'], queryFn: api.analytics.organization, enabled: corpView });
  const a = q.data;
  const refresh = () => {
    void q.refetch();
    if (corpView) void org.refetch();
  };
  const stamp = a ? `${localDate(new Date(a.generatedAt))} ${hhmm(a.generatedAt)}` : '';

  return (
    <>
      <header className="vh">
        <div>
          <h1>Indicadores de {a?.shortName ?? ''}</h1>
          <p className="sub">Calculados en vivo desde el mismo libro contable, el EMS y los registros operativos · {stamp}</p>
        </div>
        <button className="btn" onClick={refresh} disabled={q.isFetching}>Actualizar</button>
      </header>
      <ErrorBox error={q.error ?? org.error} />
      {a && <Charts a={a} />}
      {a && <h2 className="an-h">Detalle del día</h2>}
      {a && (
        <div className="grid2e">
          <Block
            h="Administración"
            rows={[
              [`Emitido ${perLabel(a.admin.period)}`, bs(a.admin.emittedCents)],
              ['Cobrado', bs(a.admin.collectedCents)],
              ['Porcentaje de cobranza', pct(a.admin.collectionRate)],
              ['Unidades en mora', `${a.admin.unitsInMora} de ${a.admin.units}`],
              ['Deuda en mora', bs(a.admin.moraDebtCents)],
              ['Presupuesto mensual', bs(a.admin.budgetCents)],
            ]}
          />
          {a.energy ? (
            <Block
              h="Energía · hoy"
              rows={[
                ['kWh generados', fmt(a.energy.pvWh / 1000, 0)],
                ['kWh consumidos', fmt(a.energy.consumedWh / 1000, 0)],
                ['Solar autoconsumida', pct(a.energy.selfConsumedRate)],
                ['Energía importada', `${fmt(a.energy.gridWh / 1000, 0)} kWh`],
                ['Energía almacenada (BESS)', `${fmt(a.energy.bessInWh / 1000, 0)} kWh`],
                ['Ahorro económico', bs(a.energy.savingsCents)],
                ['Emisiones evitadas (estimadas)', `${fmt(a.energy.avoidedKgCo2, 0)} kg CO₂`],
              ]}
            />
          ) : (
            <Block
              h="Energía"
              rows={[
                ['Módulo SMART ENERGY', 'No contratado'],
                ['Importación de red hoy', `${fmt(a.gridWhToday / 1000, 0)} kWh`],
              ]}
            />
          )}
          {a.ev && (
            <Block
              h="Movilidad · hoy"
              rows={[
                ['Cargas realizadas', a.ev.sessions],
                ['kWh suministrados', fmt(a.ev.energyWh / 1000, 1)],
                ['Ocupación actual de cargadores', pct(a.ev.occupancy)],
                ['Ingresos', bs(a.ev.revenueCents)],
                ['Usuarios activos', a.ev.activeUsers],
                ['Tiempo promedio de carga', a.ev.avgChargeMinutes ? `${fmt(a.ev.avgChargeMinutes / 60, 1)} h` : '–'],
              ]}
            />
          )}
          <Block
            h="Operaciones"
            rows={[
              ['Incidencias del día', a.ops.incidents],
              ['Mantenimientos vencidos', a.ops.overdueMaintenance],
              ['Órdenes pendientes', a.ops.pendingOrders],
              ['Disponibilidad de cargadores', pct(a.ops.chargerAvailability)],
              ['Visitas registradas', a.ops.visits],
              ['Paquetes en portería', a.ops.pendingParcels],
            ]}
          />
        </div>
      )}
      {corpView && org.data && (
        <section className="panel">
          <div className="ph">
            <h2>Comparación entre condominios</h2>
            <span className="tag">Vista corporativa</span>
          </div>
          <Compare lab="Cobranza del período" rows={org.data.map((x) => [x.shortName, x.collectionRate])} fm={pct} />
          <Compare lab="Energía propia sobre demanda (hoy)" rows={org.data.map((x) => [x.shortName, x.ownEnergyRate])} fm={pct} />
          <Compare lab="Energía entregada a EV hoy (kWh)" rows={org.data.map((x) => [x.shortName, x.evWhToday / 1000])} fm={(v) => fmt(v, 1)} />
        </section>
      )}
    </>
  );
}

// ---------- Gráficos ----------

const kwh = (wh: number) => wh / 1000;
const bsShort = (cents: number) => {
  const v = cents / 100;
  return v >= 1000 ? `Bs ${fmt(v / 1000, v >= 10000 ? 0 : 1)} mil` : `Bs ${fmt(v)}`;
};
const dayLabel = (d: string) => {
  const dt = new Date(`${d}T12:00:00-04:00`);
  return `${dt.toLocaleDateString('es-BO', { weekday: 'short', timeZone: 'America/La_Paz' }).replace('.', '')} ${d.slice(8)}`;
};
const PRIORITY: Record<TicketPriority, string> = { URGENT: 'Urgente', HIGH: 'Alta', MEDIUM: 'Media', LOW: 'Baja' };

function Charts({ a }: { a: CondominiumAnalytics }) {
  const t = a.trends;
  const openOrders = t.tickets.byStatus.OPEN + t.tickets.byStatus.IN_PROGRESS;
  return (
    <>
      <div className="kpis rings">
        <RingStat value={a.admin.collectionRate} label={`Cobranza ${perLabel(a.admin.period)}`} detail={`${bs(a.admin.collectedCents)} de ${bs(a.admin.emittedCents)}`} />
        <RingStat
          value={a.admin.units ? (a.admin.units - a.admin.unitsInMora) / a.admin.units : 0}
          label="Unidades sin mora"
          detail={`${a.admin.unitsInMora} en mora · ${bs(a.admin.moraDebtCents)}`}
          color={SERIES[1]}
        />
        <RingStat value={a.ownEnergyRate} label="Energía propia hoy" detail={a.energy ? `${fmt(kwh(a.energy.pvWh))} kWh solares` : 'Sin SMART ENERGY'} color={SERIES[2]} />
        <RingStat value={a.ops.chargerAvailability} label="Cargadores disponibles" detail={`${openOrders} órdenes abiertas`} color={SERIES[3]} />
      </div>

      <div className="an-grid">
        <CollectionChart a={a} />
        <section className="panel">
          <div className="ph">
            <h2>¿De dónde sale lo facturado?</h2>
            <span className="tag">{perLabel(a.admin.period)}</span>
          </div>
          <RevenueDonut a={a} />
        </section>
      </div>

      <div className="grid2e">
        {t.energy && <EnergyChart rows={t.energy} />}
        {t.ev && <EvChart rows={t.ev} />}
      </div>

      <div className="an-grid">
        <section className="panel">
          <div className="ph">
            <h2>Visitas y paquetería</h2>
            <span className="tag">Últimos 14 días</span>
          </div>
          <Columns
            labels={t.access.map((r) => dayLabel(r.date))}
            series={[
              { name: 'Pases de visita', color: SERIES[0], values: t.access.map((r) => r.visits) },
              { name: 'Paquetes recibidos', color: SERIES[1], values: t.access.map((r) => r.parcels) },
            ]}
            format={(v) => fmt(v)}
            integer
            tickEvery={2}
          />
          <DataTable head={['Día', 'Visitas', 'Paquetes']} rows={t.access.map((r) => [r.date, r.visits, r.parcels])} />
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Mantenimiento</h2>
            <span className="tag">{openOrders} abiertas</span>
          </div>
          <h3 className="an-sub">Órdenes por estado</h3>
          <HBars rows={(Object.keys(t.tickets.byStatus) as TicketStatus[]).map((s) => ({ name: LABELS.ticketStatus[s], value: t.tickets.byStatus[s] }))} />
          <h3 className="an-sub">Abiertas por prioridad</h3>
          <HBars
            color={SERIES[2]}
            rows={(['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as TicketPriority[]).map((p) => ({ name: PRIORITY[p], value: t.tickets.openByPriority[p] }))}
          />
          <p className="note">{a.ops.overdueMaintenance} mantenimientos preventivos vencidos · {a.ops.incidents} incidencias hoy</p>
        </section>
      </div>
    </>
  );
}

function CollectionChart({ a }: { a: CondominiumAnalytics }) {
  const rows = a.trends.collection;
  const avg = rows.filter((r) => r.emittedCents).reduce((s, r, _, all) => s + r.collectedCents / r.emittedCents / all.length, 0);
  return (
    <section className="panel">
      <div className="ph">
        <h2>Cobranza de los últimos 6 meses</h2>
        <span className="tag">Promedio {pct(avg)}</span>
      </div>
      <Columns
        labels={rows.map((r) => perLabel(r.period))}
        series={[
          { name: 'Emitido', color: CONTEXT, values: rows.map((r) => r.emittedCents) },
          { name: 'Cobrado', color: SERIES[0], values: rows.map((r) => r.collectedCents) },
        ]}
        format={bs}
        axisFormat={bsShort}
      />
      <DataTable
        head={['Período', 'Emitido', 'Cobrado', 'Cobranza']}
        rows={rows.map((r) => [perLabel(r.period), bs(r.emittedCents), bs(r.collectedCents), r.emittedCents ? pct(r.collectedCents / r.emittedCents) : '–'])}
      />
    </section>
  );
}

// El color sigue al concepto, no a su posición: así no cambia de un mes a otro.
const CONCEPT = {
  expensa: { name: 'Expensas', color: SERIES[0] },
  extra: { name: 'Cuotas extraordinarias', color: SERIES[1] },
  ev: { name: 'Carga de vehículos', color: SERIES[3] },
  reserva: { name: 'Reservas de áreas', color: SERIES[2] },
} as const;

function RevenueDonut({ a }: { a: CondominiumAnalytics }) {
  const rows = a.trends.billedByConcept;
  const items = rows.map((r) => ({ name: CONCEPT[r.concept].name, value: r.cents, color: CONCEPT[r.concept].color }));
  const total = rows.reduce((t, r) => t + r.cents, 0);
  return (
    <>
      <Donut items={items} format={bs} center={bsShort(total)} sub="facturado" />
      <DataTable head={['Concepto', 'Facturado']} rows={rows.map((r) => [CONCEPT[r.concept].name, bs(r.cents)])} />
    </>
  );
}

function EnergyChart({ rows }: { rows: NonNullable<CondominiumAnalytics['trends']['energy']> }) {
  return (
    <section className="panel">
      <div className="ph">
        <h2>Energía de la semana</h2>
        <span className="tag">kWh por día</span>
      </div>
      <Columns
        labels={rows.map((r) => dayLabel(r.date))}
        series={[
          { name: 'Solar generada', color: SERIES[2], values: rows.map((r) => kwh(r.pvWh)) },
          { name: 'Consumo total', color: SERIES[1], values: rows.map((r) => kwh(r.consumedWh)) },
          { name: 'Importada de red', color: CONTEXT, values: rows.map((r) => kwh(r.gridWh)) },
        ]}
        format={(v) => `${fmt(v, 1)} kWh`}
        axisFormat={(v) => fmt(v)}
      />
      <DataTable
        head={['Día', 'Solar kWh', 'Consumo kWh', 'Red kWh', 'Solar usada kWh']}
        rows={rows.map((r) => [r.date, fmt(kwh(r.pvWh), 1), fmt(kwh(r.consumedWh), 1), fmt(kwh(r.gridWh), 1), fmt(kwh(r.selfPvWh), 1)])}
      />
    </section>
  );
}

type EvMetric = 'energy' | 'sessions' | 'revenue';
function EvChart({ rows }: { rows: NonNullable<CondominiumAnalytics['trends']['ev']> }) {
  const [m, setM] = useState<EvMetric>('energy');
  const [days, setDays] = useState<7 | 14>(14);
  const r = rows.slice(-days);
  const pick = {
    energy: { name: 'kWh entregados', values: r.map((x) => kwh(x.energyWh)), format: (v: number) => `${fmt(v, 1)} kWh`, axis: (v: number) => fmt(v, v % 1 ? 1 : 0), integer: false },
    sessions: { name: 'Cargas', values: r.map((x) => x.sessions), format: (v: number) => fmt(v), axis: (v: number) => fmt(v), integer: true },
    revenue: { name: 'Ingresos', values: r.map((x) => x.revenueCents), format: bs, axis: bsShort, integer: false },
  }[m];
  const total = pick.values.reduce((t, v) => t + v, 0);
  return (
    <section className="panel">
      <div className="ph">
        <h2>Movilidad eléctrica</h2>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <div className="seg" role="group" aria-label="Métrica">
            {(['energy', 'sessions', 'revenue'] as EvMetric[]).map((k) => (
              <button key={k} className={m === k ? 'on' : ''} onClick={() => setM(k)}>
                {{ energy: 'kWh', sessions: 'Cargas', revenue: 'Ingresos' }[k]}
              </button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Rango">
            {([7, 14] as const).map((d) => (
              <button key={d} className={days === d ? 'on' : ''} onClick={() => setDays(d)}>
                {d} días
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="an-total">
        <b>{pick.format(total)}</b> en {days} días
      </p>
      <Columns labels={r.map((x) => dayLabel(x.date))} series={[{ name: pick.name, color: SERIES[3], values: pick.values }]} format={pick.format} axisFormat={pick.axis} integer={pick.integer} tickEvery={days > 7 ? 2 : 1} />
      <DataTable head={['Día', 'Cargas', 'kWh', 'Ingresos']} rows={r.map((x) => [x.date, x.sessions, fmt(kwh(x.energyWh), 1), bs(x.revenueCents)])} />
    </section>
  );
}

function Block({ h, rows }: { h: string; rows: Rows }) {
  return (
    <section className="panel">
      <div className="ph">
        <h2>{h}</h2>
      </div>
      <dl className="dl">
        {rows.map(([k, v]) => (
          <div key={k} style={{ display: 'contents' }}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** `cmp` del prototipo: barras relativas al máximo. */
function Compare({ lab, rows, fm }: { lab: string; rows: [string, number][]; fm: (v: number) => string }) {
  const mx = Math.max(1e-9, ...rows.map((r) => r[1]));
  return (
    <>
      <h3 style={{ margin: '14px 0 8px' }}>{lab}</h3>
      <div className="bars">
        {rows.map(([name, v]) => (
          <div key={name} className="bar">
            <span>{name}</span>
            <div className="tr">
              <i style={{ width: `${(v / mx) * 100}%` }} />
            </div>
            <span className="num">{fm(v)}</span>
          </div>
        ))}
      </div>
    </>
  );
}
