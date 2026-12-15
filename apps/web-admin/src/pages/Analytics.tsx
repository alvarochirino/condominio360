import { useQuery } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { api } from '../api';
import { useLayout } from '../components/Layout';
import { ErrorBox } from '../components/ui';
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
