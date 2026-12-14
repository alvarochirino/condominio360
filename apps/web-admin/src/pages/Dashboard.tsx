import { useQuery } from '@tanstack/react-query';
import { formatBs, whToKwh } from '@condominio360/shared';
import { api } from '../api';
import { ErrorBox, Stat } from '../components/ui';

export function DashboardPage() {
  const { data, error } = useQuery({ queryKey: ['dashboard'], queryFn: api.dashboard.summary });
  if (error) return <ErrorBox error={error} />;
  if (!data) return <div className="muted">Cargando indicadores…</div>;
  const collectionRate = data.monthBilledCents > 0 ? Math.round((data.monthCollectedCents / data.monthBilledCents) * 100) : 0;
  return (
    <div className="grid" style={{ gap: '1.4rem' }}>
      <div className="grid cols-4">
        <Stat label="Facturado este mes" value={formatBs(data.monthBilledCents)} />
        <Stat label="Recaudado este mes" value={formatBs(data.monthCollectedCents)} />
        <Stat label="Tasa de cobro" value={`${collectionRate} %`} />
        <Stat label="Mora vencida" value={formatBs(data.overdueCents)} tone={data.overdueCents > 0 ? 'warn' : undefined} />
      </div>
      <div className="grid cols-4">
        <Stat label="Unidades / residentes" value={`${data.units} / ${data.residents}`} />
        <Stat label="Unidades en mora" value={data.overdueUnits} tone={data.overdueUnits > 0 ? 'warn' : undefined} />
        <Stat label="Pagos por confirmar" value={data.pendingPayments} />
        <Stat label="Tickets abiertos" value={data.openTickets} />
        <Stat label="Reservas próximas" value={data.upcomingReservations} />
        <Stat label="Paquetes en portería" value={data.parcelsWaiting} />
      </div>
      {data.smartCharge && (
        <>
          <h2>⚡ SMART CHARGE</h2>
          <div className="grid cols-4">
            <Stat tone="ev" label="Cargadores" value={data.smartCharge.chargers} />
            <Stat tone="ev" label="Conectores libres" value={data.smartCharge.connectorsAvailable} />
            <Stat tone="ev" label="Cargas en curso" value={data.smartCharge.activeSessions} />
            <Stat tone="ev" label="Energía entregada (mes)" value={`${whToKwh(data.smartCharge.monthEnergyWh, 1)} kWh`} />
            <Stat tone="ev" label="Ingresos por carga (mes)" value={formatBs(data.smartCharge.monthRevenueCents)} />
          </div>
        </>
      )}
    </div>
  );
}
