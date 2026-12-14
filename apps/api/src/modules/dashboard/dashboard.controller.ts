import { Controller, Get, Module, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { STAFF_ROLES, type DashboardSummary, type FeedItem } from '@condominio360/shared';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles } from '../../common/decorators';
import { laPazDay } from '../../common/time';
import { PrismaService } from '../../prisma/prisma.service';
import { auditToFeed, mergeFeed, notificationsToFeed, sessionsToFeed } from './feed';

/** Inicio del mes actual en hora de Bolivia (UTC-4). */
function monthStart() {
  const ym = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' }).format(new Date());
  return new Date(`${ym.slice(0, 7)}-01T00:00:00-04:00`);
}

@ApiTags('dashboard')
@ApiBearerAuth()
@Controller()
export class DashboardController {
  constructor(private readonly prisma: PrismaService) {}

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'TECNICO')
  @Get('dashboard/summary')
  async summary(@Ctx() ctx: RequestContext): Promise<DashboardSummary> {
    const condominiumId = ctx.condominiumId;
    const from = monthStart();
    const now = new Date();
    const [units, residents, billed, collected, overdue, pendingPayments, openTickets, upcoming, parcels] =
      await Promise.all([
        this.prisma.unit.count({ where: { condominiumId } }),
        this.prisma.unitResident.count({ where: { endDate: null, unit: { condominiumId } } }),
        this.prisma.charge.aggregate({
          where: { condominiumId, status: { not: 'VOID' }, createdAt: { gte: from } },
          _sum: { amountCents: true },
        }),
        this.prisma.payment.aggregate({
          where: { condominiumId, status: 'CONFIRMED', confirmedAt: { gte: from } },
          _sum: { amountCents: true },
        }),
        this.prisma.charge.findMany({
          where: { condominiumId, status: { in: ['PENDING', 'PARTIAL'] }, dueDate: { lt: now } },
          select: { unitId: true, amountCents: true, paidCents: true },
        }),
        this.prisma.payment.count({ where: { condominiumId, status: 'PENDING' } }),
        this.prisma.maintenanceTicket.count({ where: { condominiumId, status: { in: ['OPEN', 'IN_PROGRESS'] } } }),
        this.prisma.reservation.count({ where: { condominiumId, status: { in: ['PENDING', 'APPROVED'] }, startsAt: { gte: now } } }),
        this.prisma.parcel.count({ where: { condominiumId, status: 'RECEIVED' } }),
      ]);

    const summary: DashboardSummary = {
      units,
      residents,
      monthBilledCents: billed._sum.amountCents ?? 0,
      monthCollectedCents: collected._sum.amountCents ?? 0,
      overdueCents: overdue.reduce((s, c) => s + c.amountCents - c.paidCents, 0),
      overdueUnits: new Set(overdue.map((c) => c.unitId)).size,
      pendingPayments,
      openTickets,
      upcomingReservations: upcoming,
      parcelsWaiting: parcels,
    };

    if (ctx.modules.includes('SMART_CHARGE')) {
      const [chargers, available, active, month, faulted] = await Promise.all([
        this.prisma.charger.count({ where: { condominiumId } }),
        this.prisma.connector.count({ where: { status: 'AVAILABLE', charger: { condominiumId } } }),
        this.prisma.chargeSession.count({ where: { condominiumId, status: 'ACTIVE' } }),
        this.prisma.chargeSession.aggregate({
          where: { condominiumId, status: 'COMPLETED', endedAt: { gte: from } },
          _sum: { energyWh: true, costCents: true },
        }),
        this.prisma.charger.count({ where: { condominiumId, status: { in: ['FAULTED', 'OFFLINE'] } } }),
      ]);
      summary.smartCharge = {
        chargers,
        connectorsAvailable: available,
        activeSessions: active,
        monthEnergyWh: month._sum.energyWh ?? 0,
        monthRevenueCents: month._sum.costCents ?? 0,
        chargersFaulted: faulted,
      };
    }
    return summary;
  }

  /** Novedades del día (Control Room): auditoría + notificaciones al personal + sesiones de carga. */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'TECNICO')
  @Get('dashboard/feed')
  async feed(@Ctx() ctx: RequestContext): Promise<FeedItem[]> {
    const condominiumId = ctx.condominiumId;
    const { start } = laPazDay();
    const [audits, notifs, sessions] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: { condominiumId, createdAt: { gte: start }, action: { not: 'LOGIN' } },
        select: { createdAt: true, action: true, entityId: true, entity: true, data: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      this.prisma.notification.findMany({
        // Sólo avisos al personal del condominio (los de residentes repiten lo que ya informan las sesiones).
        where: { condominiumId, createdAt: { gte: start }, user: { memberships: { some: { condominiumId, role: { in: STAFF_ROLES } } } } },
        select: { createdAt: true, title: true, body: true },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      ctx.modules.includes('SMART_CHARGE')
        ? this.prisma.chargeSession.findMany({
            where: { condominiumId, OR: [{ startedAt: { gte: start } }, { endedAt: { gte: start } }] },
            select: {
              startedAt: true, endedAt: true, status: true, energyWh: true, costCents: true, stopReason: true, vehicleKind: true,
              unit: { select: { code: true } },
              connector: { select: { charger: { select: { name: true } } } },
            },
            take: 100,
          })
        : [],
    ]);

    const ids = (entity: string) => audits.filter((a) => a.entity === entity && a.entityId).map((a) => a.entityId!);
    const [payments, passes, parcels, chargers] = await Promise.all([
      this.prisma.payment.findMany({ where: { id: { in: ids('Payment') }, condominiumId }, select: { id: true, unit: { select: { code: true } } } }),
      this.prisma.accessPass.findMany({ where: { id: { in: ids('AccessPass') }, condominiumId }, select: { id: true, visitorName: true, unit: { select: { code: true } } } }),
      this.prisma.parcel.findMany({ where: { id: { in: ids('Parcel') }, condominiumId }, select: { id: true, unit: { select: { code: true } } } }),
      this.prisma.charger.findMany({ where: { id: { in: ids('Charger') }, condominiumId }, select: { id: true, name: true } }),
    ]);
    const lookups = {
      paymentUnit: new Map(payments.map((p) => [p.id, p.unit.code])),
      passInfo: new Map(passes.map((p) => [p.id, { visitor: p.visitorName, unit: p.unit?.code ?? null }])),
      parcelUnit: new Map(parcels.map((p) => [p.id, p.unit.code])),
      chargerName: new Map(chargers.map((c) => [c.id, c.name])),
    };

    return mergeFeed(
      audits.map((a) => auditToFeed(a, lookups)).filter((x): x is FeedItem => x !== null),
      notificationsToFeed(notifs),
      sessionsToFeed(
        sessions.map((s) => ({ ...s, charger: s.connector.charger.name, unit: s.unit?.code ?? null })),
        start,
      ),
    );
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Get('audit')
  audit(@Ctx() ctx: RequestContext, @Query('entity') entity?: string) {
    return this.prisma.auditLog.findMany({
      where: { condominiumId: ctx.condominiumId, ...(entity ? { entity } : {}) },
      include: { user: { select: { fullName: true, email: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
  }
}

@Module({ controllers: [DashboardController] })
export class DashboardModule {}
