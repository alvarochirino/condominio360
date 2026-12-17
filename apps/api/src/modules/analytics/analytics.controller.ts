import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { shortName, type AnalyticsTrends, type CondominiumAnalytics, type OrganizationAnalyticsRow, type TicketPriority, type TicketStatus } from '@condominio360/shared';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { laPazDay, periodRange } from '../../common/time';
import { periodTotals, type Concept } from '../finance/ledger';
import { PrismaService } from '../../prisma/prisma.service';
import { EnergyModule } from '../energy/energy.controller';
import { EnergyService, ownEnergyRate } from '../energy/energy.service';
import { FinanceModule } from '../finance/finance.module';
import { FinanceService } from '../finance/finance.service';

const DAY_MS = 86_400_000;

/**
 * Indicadores (W9), calculados en vivo desde el mismo libro contable, el EMS y los registros operativos
 * (prototipo `V.analytics`).
 */
@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly finance: FinanceService,
    private readonly energy: EnergyService,
  ) {}

  async condominium(condominiumId: string, now = new Date()): Promise<CondominiumAnalytics> {
    const { start } = laPazDay(now);
    const [condo, modules, fin, live] = await Promise.all([
      this.prisma.condominium.findUniqueOrThrow({ where: { id: condominiumId } }),
      this.prisma.condominiumModule.findMany({ where: { condominiumId, enabled: true }, select: { key: true } }),
      this.finance.summary(condominiumId),
      this.energy.live(condominiumId, now),
    ]);
    const keys = new Set(modules.map((m) => m.key));
    const d = live.day;
    const kwh = (wh: number) => wh / 1000;

    const energy = live.hasSolar
      ? {
          pvWh: d.pvWh,
          consumedWh: d.loadWh + d.evWh,
          selfConsumedRate: d.pvWh ? d.selfPvWh / d.pvWh : 0,
          gridWh: d.gridWh,
          bessInWh: d.bessInWh,
          savingsCents: Math.round(kwh(d.selfPvWh) * live.site.gridCentsPerKwh),
          avoidedKgCo2: kwh(d.selfPvWh) * live.site.emissionFactor,
        }
      : null;

    const [chargers, sessionsToday, active, faultTickets, gridEvents, assets, pendingOrders, visits, pendingParcels] = await Promise.all([
      this.prisma.charger.findMany({ where: { condominiumId }, select: { status: true } }),
      this.prisma.chargeSession.findMany({
        where: { condominiumId, status: 'COMPLETED', endedAt: { gte: start } },
        select: { unitId: true, energyWh: true, costCents: true, startedAt: true, endedAt: true },
      }),
      this.prisma.chargeSession.findMany({ where: { condominiumId, status: { in: ['PENDING', 'ACTIVE'] } }, select: { unitId: true } }),
      this.prisma.maintenanceTicket.count({ where: { condominiumId, source: 'CHARGER_FAULT', createdAt: { gte: start } } }),
      this.prisma.gridEvent.count({ where: { condominiumId, startedAt: { gte: start } } }),
      this.prisma.asset.findMany({ where: { condominiumId, active: true }, select: { lastServiceAt: true, createdAt: true, periodDays: true } }),
      this.prisma.maintenanceTicket.count({ where: { condominiumId, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
      this.prisma.accessPass.count({ where: { condominiumId, createdAt: { gte: start } } }),
      this.prisma.parcel.count({ where: { condominiumId, status: 'RECEIVED' } }),
    ]);

    const ev = keys.has('SMART_CHARGE')
      ? {
          sessions: sessionsToday.length,
          energyWh: sessionsToday.reduce((t, s) => t + s.energyWh, 0),
          occupancy: chargers.length ? active.length / chargers.length : 0,
          revenueCents: sessionsToday.reduce((t, s) => t + s.costCents, 0),
          activeUsers: new Set([...sessionsToday, ...active].map((s) => s.unitId).filter(Boolean)).size,
          avgChargeMinutes: avgMinutes(sessionsToday),
        }
      : null;
    const trends = await this.trends(condominiumId, now, fin.period, live.hasSolar, keys.has('SMART_CHARGE'));
    const down = chargers.filter((c) => ['FAULTED', 'UNAVAILABLE', 'OFFLINE'].includes(c.status)).length;

    return {
      condominiumId,
      name: condo.name,
      shortName: shortName(condo.name),
      generatedAt: now.toISOString(),
      admin: {
        period: fin.period,
        emittedCents: fin.emittedCents,
        collectedCents: fin.collectedCents,
        collectionRate: collectionRate(fin.emittedCents, fin.collectedCents),
        units: fin.units,
        unitsInMora: fin.unitsInMora,
        moraDebtCents: fin.moraDebtCents,
        budgetCents: fin.budgetCents,
      },
      energy,
      gridWhToday: d.gridWh,
      ownEnergyRate: ownEnergyRate(d),
      ev,
      ops: {
        incidents: faultTickets + gridEvents,
        overdueMaintenance: assets.filter((a) => (a.lastServiceAt ?? a.createdAt).getTime() + a.periodDays * DAY_MS < now.getTime()).length,
        pendingOrders,
        chargerAvailability: chargers.length ? (chargers.length - down) / chargers.length : 1,
        visits,
        pendingParcels,
      },
      trends,
    };
  }

  /** Series pa' los gráficos: todo filtrado por condominio y agrupado por día o período de La Paz. */
  private async trends(condominiumId: string, now: Date, period: string, hasSolar: boolean, hasEv: boolean): Promise<AnalyticsTrends> {
    const periods = lastPeriods(period, 6);
    const days14 = lastDays(now, 14);
    const days7 = days14.slice(-7);
    const from14 = new Date(`${days14[0]}T00:00:00-04:00`);
    const [charges, sessions, tickets, passes, parcels, energy] = await Promise.all([
      // Candidatos de los 6 períodos; periodTotals (la regla de Finanzas) decide a qué período va cada cargo.
      this.prisma.charge.findMany({
        where: {
          condominiumId,
          status: { not: 'VOID' },
          OR: [{ type: { in: ['EXPENSA', 'EXTRAORDINARIA'] }, period: { gte: periods[0] } }, { createdAt: { gte: periodRange(periods[0]).from } }],
        },
        select: { unitId: true, type: true, period: true, amountCents: true, paidCents: true, createdAt: true },
      }),
      hasEv
        ? this.prisma.chargeSession.findMany({
            where: { condominiumId, status: 'COMPLETED', endedAt: { gte: from14 } },
            select: { endedAt: true, energyWh: true, costCents: true },
          })
        : Promise.resolve([]),
      this.prisma.maintenanceTicket.groupBy({ by: ['status', 'priority'], where: { condominiumId }, _count: { _all: true } }),
      this.prisma.accessPass.findMany({ where: { condominiumId, createdAt: { gte: from14 } }, select: { createdAt: true } }),
      this.prisma.parcel.findMany({ where: { condominiumId, receivedAt: { gte: from14 } }, select: { receivedAt: true } }),
      hasSolar ? Promise.all(days7.map((d) => this.energy.totals(condominiumId, d))) : Promise.resolve(null),
    ]);

    const totals = periods.map((p) => periodTotals(charges, p));
    const current = totals[totals.length - 1].byConcept;

    const byStatus: Record<TicketStatus, number> = { OPEN: 0, IN_PROGRESS: 0, RESOLVED: 0, CLOSED: 0 };
    const openByPriority: Record<TicketPriority, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, URGENT: 0 };
    for (const t of tickets) {
      byStatus[t.status] += t._count._all;
      if (t.status === 'OPEN' || t.status === 'IN_PROGRESS') openByPriority[t.priority] += t._count._all;
    }

    const evDays = bucketByDay(days14, sessions, (s) => s.endedAt);
    const visitDays = bucketByDay(days14, passes, (p) => p.createdAt);
    const parcelDays = bucketByDay(days14, parcels, (p) => p.receivedAt);

    return {
      collection: periods.map((p, i) => ({ period: p, emittedCents: totals[i].emitted, collectedCents: totals[i].collected })),
      billedByConcept: (Object.keys(current) as Concept[]).map((concept) => ({ concept, cents: current[concept] })).filter((r) => r.cents > 0).sort((a, b) => b.cents - a.cents),
      energy: energy
        ? energy.map((d, i) => ({ date: days7[i], pvWh: d.pvWh, consumedWh: d.loadWh + d.evWh, gridWh: d.gridWh, selfPvWh: d.selfPvWh }))
        : null,
      ev: hasEv
        ? days14.map((date) => {
            const rows = evDays.get(date) ?? [];
            return { date, sessions: rows.length, energyWh: rows.reduce((t, s) => t + s.energyWh, 0), revenueCents: rows.reduce((t, s) => t + s.costCents, 0) };
          })
        : null,
      tickets: { byStatus, openByPriority },
      access: days14.map((date) => ({ date, visits: visitDays.get(date)?.length ?? 0, parcels: parcelDays.get(date)?.length ?? 0 })),
    };
  }

  /** Comparación entre los condominios de la organización del condominio activo (vista corporativa). */
  async organization(condominiumId: string): Promise<OrganizationAnalyticsRow[]> {
    const { organizationId } = await this.prisma.condominium.findUniqueOrThrow({ where: { id: condominiumId }, select: { organizationId: true } });
    const condos = await this.prisma.condominium.findMany({ where: { organizationId }, orderBy: { createdAt: 'asc' }, select: { id: true, name: true } });
    return Promise.all(
      condos.map(async (c) => {
        const [fin, live] = await Promise.all([this.finance.summary(c.id), this.energy.live(c.id)]);
        return {
          condominiumId: c.id,
          name: c.name,
          shortName: shortName(c.name),
          collectionRate: collectionRate(fin.emittedCents, fin.collectedCents),
          ownEnergyRate: ownEnergyRate(live.day),
          evWhToday: live.day.evWh,
        };
      }),
    );
  }
}

/** Cobrado sobre emitido del período (`cobranza(t).r`), 0–1. */
export const collectionRate = (emitted: number, collected: number) => (emitted ? Math.min(1, collected / emitted) : 0);

/** Los últimos `n` períodos AAAA-MM terminando en `p`, del más viejo al actual. */
export function lastPeriods(p: string, n: number): string[] {
  let [y, m] = p.split('-').map(Number);
  const out: string[] = [];
  for (let i = 0; i < n; i++) {
    out.unshift(`${y}-${String(m).padStart(2, '0')}`);
    if (--m === 0) [y, m] = [y - 1, 12];
  }
  return out;
}

/** Los últimos `n` días de La Paz (AAAA-MM-DD) terminando hoy, del más viejo al actual. */
export function lastDays(now: Date, n: number): string[] {
  return Array.from({ length: n }, (_, i) => laPazDay(new Date(now.getTime() - (n - 1 - i) * DAY_MS)).date);
}

/** Agrupa filas por día de La Paz; ignora las que caen fuera de `days` o sin fecha. */
export function bucketByDay<T>(days: string[], rows: T[], at: (r: T) => Date | null): Map<string, T[]> {
  const out = new Map<string, T[]>(days.map((d) => [d, []]));
  for (const r of rows) {
    const t = at(r);
    if (t) out.get(laPazDay(t).date)?.push(r);
  }
  return out;
}

/** Tiempo promedio de carga (minutos) de las sesiones cerradas; null si no hay. */
export function avgMinutes(rows: { startedAt: Date | null; endedAt: Date | null }[]) {
  const ms = rows.filter((s) => s.startedAt && s.endedAt).map((s) => s.endedAt!.getTime() - s.startedAt!.getTime());
  return ms.length ? ms.reduce((a, b) => a + b, 0) / ms.length / 60_000 : null;
}

@ApiTags('analytics')
@ApiBearerAuth()
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'TECNICO')
  @RequireModule('ANALYTICS')
  @Get('condominium')
  condominium(@Ctx() ctx: RequestContext) {
    return this.analytics.condominium(ctx.condominiumId);
  }

  /** Sólo el perfil corporativo. */
  @Roles('ORG_ADMIN', 'SUPER_ADMIN')
  @Get('organization')
  organization(@Ctx() ctx: RequestContext) {
    return this.analytics.organization(ctx.condominiumId);
  }
}

@Module({
  imports: [FinanceModule, EnergyModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
})
export class AnalyticsModule {}
