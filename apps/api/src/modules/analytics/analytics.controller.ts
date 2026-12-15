import { Controller, Get, Injectable, Module } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { shortName, type CondominiumAnalytics, type OrganizationAnalyticsRow } from '@condominio360/shared';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { laPazDay } from '../../common/time';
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
