import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import {
  ChargeBilling,
  ConnectorType,
  Prisma,
  VehicleKind,
  type Tariff as TariffRow,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import {
  energyCostCents,
  chargeTime,
  estimateCharge,
  formatBs,
  RealtimeEvent,
  whToKwh,
  type ChargeSession,
  type Charger,
  type ChargerReservation,
  type ChargingPolicy,
  type Vehicle,
  type Wallet,
} from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { PrismaService } from '../../prisma/prisma.service';
import { FinanceService } from '../finance/finance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { EcoService } from '../green/eco.controller';
import { OcppClientService } from './ocpp-client.service';
import { markChargerRepaired, nextTicketNumber } from '../maintenance/tickets';
import {
  allocatePower,
  canStartAnother,
  DEFAULT_POLICY,
  exceedsMaxDuration,
  idleFee,
  requestKw,
  reservationExpiry,
  type PolicyRules,
} from './charging-policy';

const TZ = 'America/La_Paz';
/** Capacidad útil típica de batería por tipo de vehículo (kWh) y potencia AC a bordo (kW). */
const VEHICLE_DEFAULTS: Record<VehicleKind, { batteryKwh: number; maxKw: number }> = {
  AUTO: { batteryKwh: 60, maxKw: 11 },
  MOTO: { batteryKwh: 4, maxKw: 2.2 },
};

export function localHour(d: Date, tz = TZ) {
  return Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', hour12: false }).format(d)) % 24;
}

function inWindow(hour: number, start: number | null, end: number | null) {
  if (start === null || end === null) return true;
  return start <= end ? hour >= start && hour < end : hour >= start || hour < end;
}

const chargerInclude = {
  connectors: { orderBy: { connectorNumber: 'asc' } },
  ownerUnit: { select: { code: true } },
} satisfies Prisma.ChargerInclude;
export const sessionInclude = {
  connector: { include: { charger: { select: { name: true, chargePointId: true } } } },
  unit: { select: { code: true } },
  user: { select: { fullName: true } },
} satisfies Prisma.ChargeSessionInclude;
type SessionRow = Prisma.ChargeSessionGetPayload<{ include: typeof sessionInclude }>;

export function toCharger(c: Prisma.ChargerGetPayload<{ include: typeof chargerInclude }>): Charger {
  return {
    id: c.id,
    name: c.name,
    chargePointId: c.chargePointId,
    vendor: c.vendor,
    model: c.model,
    location: c.location,
    maxPowerKw: c.maxPowerKw,
    status: c.status,
    lastHeartbeatAt: c.lastHeartbeatAt?.toISOString() ?? null,
    ownerUnitId: c.ownerUnitId,
    ownerUnitCode: c.ownerUnit?.code ?? null,
    connectors: c.connectors.map((k) => ({
      id: k.id,
      connectorNumber: k.connectorNumber,
      type: k.type,
      maxPowerKw: k.maxPowerKw,
      status: k.status,
      parkingSpot: k.parkingSpot,
    })),
  };
}

export function toSession(s: SessionRow): ChargeSession {
  return {
    id: s.id,
    transactionId: s.transactionId,
    connectorId: s.connectorId,
    chargerName: s.connector.charger.name,
    connectorNumber: s.connector.connectorNumber,
    unitId: s.unitId,
    unitCode: s.unit?.code ?? null,
    userName: s.user?.fullName ?? null,
    status: s.status,
    billing: s.billing,
    vehicleKind: s.vehicleKind,
    targetSoc: s.targetSoc,
    startedAt: s.startedAt?.toISOString() ?? null,
    endedAt: s.endedAt?.toISOString() ?? null,
    meterStartWh: s.meterStartWh,
    meterStopWh: s.meterStopWh,
    energyWh: s.energyWh,
    powerW: s.powerW,
    soc: s.soc,
    costCents: s.costCents,
    centsPerKwh: s.centsPerKwh,
    stopReason: s.stopReason,
    vehicleLabel: s.vehicleLabel,
    batteryKwh: s.batteryKwh,
    startSoc: s.startSoc,
    priority: s.priority,
    notify80: s.notify80,
    notifyEnd: s.notifyEnd,
    idleMinutes: s.idleMinutes,
    idleFeeCents: s.idleFeeCents,
    createdAt: s.createdAt.toISOString(),
  };
}

export interface CreateChargerInput {
  name: string;
  chargePointId: string;
  location?: string;
  maxPowerKw: number;
  vendor?: string;
  model?: string;
  serialNumber?: string;
  authPassword?: string;
  connectors: { connectorNumber: number; type: ConnectorType; maxPowerKw: number; parkingSpot?: string }[];
}

@Injectable()
export class SmartChargeService {
  private readonly logger = new Logger('SmartCharge');

  constructor(
    private readonly prisma: PrismaService,
    private readonly ocpp: OcppClientService,
    private readonly finance: FinanceService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly audit: AuditService,
    private readonly eco: EcoService,
  ) {}

  // ------------------------------------------------------------------
  // Cargadores
  // ------------------------------------------------------------------

  async chargers(condominiumId: string) {
    const rows = await this.prisma.charger.findMany({
      where: { condominiumId },
      include: chargerInclude,
      orderBy: { name: 'asc' },
    });
    return rows.map(toCharger);
  }

  async createCharger(ctx: RequestContext, dto: CreateChargerInput) {
    if (!dto.connectors?.length) throw new BadRequestException('Indicá al menos un conector');
    try {
      const passwordHash = dto.authPassword ? await bcrypt.hash(dto.authPassword, 10) : null;
      const c = await this.prisma.$transaction(async (tx) => {
        const charger = await tx.charger.create({
          data: {
            condominiumId: ctx.condominiumId,
            name: dto.name,
            chargePointId: dto.chargePointId,
            location: dto.location,
            maxPowerKw: dto.maxPowerKw,
            vendor: dto.vendor,
            model: dto.model,
            serialNumber: dto.serialNumber,
            authKeyHash: passwordHash,
            connectors: { create: dto.connectors },
          },
          include: chargerInclude,
        });
        await tx.asset.create({
          data: {
            condominiumId: ctx.condominiumId,
            code: `EV-${charger.id}`,
            name: `Cargador ${charger.name}`,
            category: 'Movilidad',
            location: dto.location || 'Por asignar',
            periodDays: 180,
            chargerId: charger.id,
          },
        });
        return charger;
      });
      await this.audit.log(ctx, 'CHARGER_CREATED', 'Charger', c.id, { chargePointId: c.chargePointId });
      return toCharger(c);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Ya existe un cargador con ese identificador OCPP');
      }
      throw e;
    }
  }

  async command(ctx: RequestContext, chargerId: string, action: 'RESET' | 'ENABLE' | 'DISABLE') {
    const c = await this.prisma.charger.findFirst({ where: { id: chargerId, condominiumId: ctx.condominiumId } });
    if (!c) throw new NotFoundException('Cargador no encontrado');
    let result;
    if (action === 'RESET') result = await this.ocpp.reset(c.chargePointId);
    else {
      await this.prisma.charger.update({ where: { id: c.id }, data: { enabled: action === 'ENABLE' } });
      result = await this.ocpp
        .changeAvailability(c.chargePointId, 0, action === 'ENABLE' ? 'Operative' : 'Inoperative')
        .catch(() => ({ status: 'Pending' }));
    }
    await this.audit.log(ctx, `CHARGER_${action}`, 'Charger', c.id, { result: result.status });
    return { ok: true, status: result.status };
  }

  /** Falla informada por el operador (prototipo `evFail`): detiene la carga en curso y abre la OT correctiva. */
  async reportFault(ctx: RequestContext, chargerId: string, message?: string) {
    const c = await this.prisma.charger.findFirst({ where: { id: chargerId, condominiumId: ctx.condominiumId } });
    if (!c) throw new NotFoundException('Cargador no encontrado');
    const active = await this.prisma.chargeSession.findMany({
      where: { connector: { chargerId: c.id }, status: 'ACTIVE' },
      select: { id: true, transactionId: true },
    });
    for (const s of active) {
      await this.ocpp.remoteStop(c.chargePointId, s.transactionId).catch(() => undefined);
      await this.prisma.chargeSession.update({ where: { id: s.id }, data: { stopReason: 'Falla del cargador' } });
    }
    await this.prisma.connector.updateMany({ where: { chargerId: c.id }, data: { status: 'FAULTED' } });
    await this.prisma.charger.update({ where: { id: c.id }, data: { status: 'FAULTED' } });
    const ticket = await this.openFaultTicket(c.id, 0, undefined, message?.trim() || 'Falla reportada por el operador', true);
    await this.audit.log(ctx, 'CHARGER_FAULT_REPORTED', 'Charger', c.id, { ticket: ticket?.number ?? null });
    return this.emitCharger(c.id);
  }

  /** Marcar reparado (prototipo `evFix`): cierra las OT del cargador y lo deja disponible. */
  async repair(ctx: RequestContext, chargerId: string) {
    const c = await this.prisma.charger.findFirst({ where: { id: chargerId, condominiumId: ctx.condominiumId } });
    if (!c) throw new NotFoundException('Cargador no encontrado');
    const closed = await this.prisma.$transaction((tx) => markChargerRepaired(tx, c.id));
    await this.ocpp.changeAvailability(c.chargePointId, 0, 'Operative').catch(() => undefined);
    await this.audit.log(ctx, 'CHARGER_REPAIRED', 'Charger', c.id, { closedTickets: closed });
    return this.emitCharger(c.id);
  }

  private async emitCharger(chargerId: string) {
    const full = await this.prisma.charger.findUniqueOrThrow({ where: { id: chargerId }, include: chargerInclude });
    const dto = toCharger(full);
    this.realtime.toCondominium(full.condominiumId, RealtimeEvent.CHARGER_STATUS, dto);
    return dto;
  }

  // ------------------------------------------------------------------
  // Políticas de uso
  // ------------------------------------------------------------------

  /**
   * Aplica el margen para EV que calcula el EMS a las sesiones activas: reparte la potencia según la política
   * (prioridad u orden equitativo; por debajo de 1,4 kW la carga AC queda en pausa) y envía SetChargingProfile
   * sólo cuando el límite cambia. Un cargador desconectado no frena al resto.
   */
  async applyPowerLimits(condominiumId: string, availableKw: number) {
    const sessions = await this.prisma.chargeSession.findMany({
      where: { condominiumId, status: 'ACTIVE' },
      include: { connector: { include: { charger: { select: { chargePointId: true } } } } },
    });
    if (!sessions.length) return new Map<string, number>();
    const rules = await this.rules(condominiumId);
    const alloc = allocatePower(
      sessions.map((s) => ({
        id: s.id,
        requestKw: requestKw(s.connector.maxPowerKw, s.soc),
        priority: s.priority,
        startedAt: (s.startedAt ?? s.createdAt).getTime(),
      })),
      availableKw,
      rules.allocation,
    );
    for (const s of sessions) {
      const limitW = Math.round((alloc.get(s.id) ?? 0) * 1000);
      if (s.powerLimitW === limitW) continue;
      try {
        await this.ocpp.setChargingProfile(s.connector.charger.chargePointId, s.connector.connectorNumber, s.transactionId, limitW);
        await this.prisma.chargeSession.update({ where: { id: s.id }, data: { powerLimitW: limitW } });
      } catch (e) {
        this.logger.warn(`No se pudo limitar ${s.connector.charger.chargePointId}: ${(e as Error).message}`);
      }
    }
    return alloc;
  }

  /** Reglas vigentes del condominio (valores de ejemplo si todavía no se configuraron). */
  async rules(condominiumId: string): Promise<PolicyRules> {
    const p = await this.prisma.chargingPolicy.findUnique({ where: { condominiumId } });
    return p ?? DEFAULT_POLICY;
  }

  async policy(condominiumId: string): Promise<ChargingPolicy> {
    const [rules, tariff] = await Promise.all([
      this.rules(condominiumId),
      this.prisma.tariff.findFirst({ where: { condominiumId, active: true }, orderBy: { createdAt: 'desc' } }),
    ]);
    return {
      centsPerKwh: tariff?.centsPerKwh ?? 0,
      evMaxKw: rules.evMaxKw,
      allocation: rules.allocation,
      maxSessionMinutes: rules.maxSessionMinutes,
      reservationGraceMinutes: rules.reservationGraceMinutes,
      idleFeeCentsPerHour: rules.idleFeeCentsPerHour,
      idleGraceMinutes: rules.idleGraceMinutes,
      maxActiveSessionsPerUnit: rules.maxActiveSessionsPerUnit,
    };
  }

  /** `fEvPol` del prototipo: tarifa EV, límite total y asignación, más las políticas de uso. */
  async setPolicy(ctx: RequestContext, dto: Partial<ChargingPolicy>) {
    const { centsPerKwh, ...rules } = dto;
    await this.prisma.chargingPolicy.upsert({
      where: { condominiumId: ctx.condominiumId },
      create: { ...DEFAULT_POLICY, ...rules, condominiumId: ctx.condominiumId },
      update: rules,
    });
    if (centsPerKwh !== undefined) {
      const current = await this.prisma.tariff.findFirst({ where: { condominiumId: ctx.condominiumId, active: true }, orderBy: { createdAt: 'desc' } });
      if (!current || current.centsPerKwh !== centsPerKwh) {
        await this.setTariff(ctx, {
          name: current?.name,
          centsPerKwh,
          solarCentsPerKwh: current?.solarCentsPerKwh,
          solarStartHour: current?.solarStartHour,
          solarEndHour: current?.solarEndHour,
        });
      }
    }
    await this.audit.log(ctx, 'EV_POLICY_UPDATED', 'ChargingPolicy', ctx.condominiumId, { ...dto });
    return this.policy(ctx.condominiumId);
  }

  // ------------------------------------------------------------------
  // Tarifas y packs
  // ------------------------------------------------------------------

  async activeTariff(condominiumId: string): Promise<TariffRow> {
    const t = await this.prisma.tariff.findFirst({ where: { condominiumId, active: true }, orderBy: { createdAt: 'desc' } });
    if (!t) throw new BadRequestException('El condominio no tiene una tarifa de carga configurada');
    return t;
  }

  priceAt(t: TariffRow, at: Date) {
    if (t.solarCentsPerKwh !== null && inWindow(localHour(at), t.solarStartHour, t.solarEndHour)) {
      return t.solarCentsPerKwh;
    }
    return t.centsPerKwh;
  }

  /** Nueva tarifa: la anterior queda inactiva para conservar el historial de sesiones. */
  async setTariff(ctx: RequestContext, dto: { name?: string; centsPerKwh: number; solarCentsPerKwh?: number | null; solarStartHour?: number | null; solarEndHour?: number | null }) {
    const t = await this.prisma.$transaction(async (tx) => {
      await tx.tariff.updateMany({ where: { condominiumId: ctx.condominiumId, active: true }, data: { active: false } });
      return tx.tariff.create({
        data: {
          condominiumId: ctx.condominiumId,
          name: dto.name ?? 'Tarifa general',
          centsPerKwh: dto.centsPerKwh,
          solarCentsPerKwh: dto.solarCentsPerKwh ?? null,
          solarStartHour: dto.solarStartHour ?? null,
          solarEndHour: dto.solarEndHour ?? null,
        },
      });
    });
    await this.audit.log(ctx, 'TARIFF_UPDATED', 'Tariff', t.id, { centsPerKwh: t.centsPerKwh });
    return t;
  }

  /** Compra de pack: acredita kWh en la billetera de la unidad y carga el importe a su cuenta. */
  async buyPack(ctx: RequestContext, packId: string, unitIdInput?: string): Promise<Wallet> {
    const unitId = ctx.resolveUnit(unitIdInput);
    const pack = await this.prisma.energyPack.findFirst({ where: { id: packId, condominiumId: ctx.condominiumId, active: true } });
    if (!pack) throw new NotFoundException('Pack no disponible');
    await this.prisma.$transaction(async (tx) => {
      const wallet = await tx.wallet.upsert({
        where: { unitId },
        create: { unitId, condominiumId: ctx.condominiumId, balanceWh: pack.energyWh },
        update: { balanceWh: { increment: pack.energyWh } },
      });
      await tx.walletTransaction.create({
        data: {
          walletId: wallet.id,
          type: 'PURCHASE',
          energyWh: pack.energyWh,
          remainingWh: pack.energyWh,
          validStartHour: pack.validStartHour,
          validEndHour: pack.validEndHour,
          energyPackId: pack.id,
          description: `Compra ${pack.name}`,
        },
      });
      await this.finance.createCharge(
        ctx.condominiumId,
        {
          unitId,
          type: 'ENERGY_PACK',
          description: `${pack.name} (${whToKwh(pack.energyWh)} kWh)`,
          amountCents: pack.priceCents,
          dueDate: new Date(Date.now() + 10 * 86_400_000),
        },
        ctx,
        tx,
      );
    });
    await this.finance.applyCredit(unitId);
    await this.audit.log(ctx, 'PACK_PURCHASED', 'EnergyPack', pack.id, { unitId });
    return this.wallet(ctx, unitId);
  }

  async wallet(ctx: RequestContext, unitIdInput?: string): Promise<Wallet> {
    const unitId = ctx.resolveUnit(unitIdInput);
    const w = await this.prisma.wallet.upsert({
      where: { unitId },
      create: { unitId, condominiumId: ctx.condominiumId },
      update: {},
      include: { transactions: { orderBy: { createdAt: 'desc' }, take: 50 } },
    });
    return {
      id: w.id,
      unitId,
      balanceWh: w.balanceWh,
      transactions: w.transactions.map((t) => ({
        id: t.id,
        type: t.type,
        energyWh: t.energyWh,
        description: t.description,
        createdAt: t.createdAt.toISOString(),
      })),
    };
  }

  /** Energía de la billetera utilizable a una hora local dada (respeta ventanas de los packs). */
  private async walletAvailableAt(unitId: string, hour: number, tx: Prisma.TransactionClient = this.prisma) {
    const lots = await tx.walletTransaction.findMany({
      where: { wallet: { unitId }, type: { in: ['PURCHASE', 'ADJUSTMENT'] }, remainingWh: { gt: 0 } },
      orderBy: { createdAt: 'asc' },
    });
    return lots.filter((l) => inWindow(hour, l.validStartHour, l.validEndHour));
  }

  // ------------------------------------------------------------------
  // Estimación, reservas y sesiones
  // ------------------------------------------------------------------

  private async connectorInCondo(condominiumId: string, connectorId: string) {
    const k = await this.prisma.connector.findFirst({
      where: { id: connectorId, charger: { condominiumId } },
      include: { charger: true },
    });
    if (!k) throw new NotFoundException('Conector no encontrado');
    return k;
  }

  async estimate(ctx: RequestContext, dto: { connectorId: string; vehicleKind: VehicleKind; currentSoc: number; targetSoc: number; batteryKwh?: number }) {
    const k = await this.connectorInCondo(ctx.condominiumId, dto.connectorId);
    const tariff = await this.activeTariff(ctx.condominiumId);
    const now = new Date();
    const cents = this.priceAt(tariff, now);
    const v = VEHICLE_DEFAULTS[dto.vehicleKind];
    const e = estimateCharge({
      batteryKwh: dto.batteryKwh ?? v.batteryKwh,
      currentSoc: dto.currentSoc,
      targetSoc: dto.targetSoc,
      connectorKw: k.maxPowerKw,
      vehicleMaxKw: v.maxKw,
      centsPerKwh: cents,
    });
    let walletBalanceWh: number | null = null;
    if (ctx.unitIds[0]) {
      const lots = await this.walletAvailableAt(ctx.unitIds[0], localHour(now));
      walletBalanceWh = lots.reduce((s, l) => s + (l.remainingWh ?? 0), 0);
    }
    return { ...e, centsPerKwh: cents, tariffName: tariff.name, walletBalanceWh };
  }

  async reservations(ctx: RequestContext, mine: boolean) {
    const rows = await this.prisma.chargerReservation.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(mine || !ctx.isStaff ? { unitId: { in: ctx.unitIds } } : {}),
        endsAt: { gte: new Date(Date.now() - 86_400_000) },
      },
      include: { connector: { include: { charger: { select: { name: true } } } } },
      orderBy: { startsAt: 'asc' },
    });
    return rows.map((r) => this.toReservation(r));
  }

  private toReservation(r: Prisma.ChargerReservationGetPayload<{ include: { connector: { include: { charger: { select: { name: true } } } } } }>): ChargerReservation {
    return {
      id: r.id,
      connectorId: r.connectorId,
      chargerName: r.connector.charger.name,
      connectorNumber: r.connector.connectorNumber,
      unitId: r.unitId,
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      targetSoc: r.targetSoc,
      vehicleKind: r.vehicleKind,
      billing: r.billing,
      startSoc: r.startSoc,
      estimatedWh: r.estimatedWh,
      estimatedMinutes: r.estimatedMinutes,
      status: r.status,
    };
  }

  async reserve(
    ctx: RequestContext,
    dto: { connectorId: string; startsAt: string; durationMinutes: number; targetSoc: number; vehicleKind: VehicleKind; unitId?: string; billing?: ChargeBilling; startSoc?: number; batteryKwh?: number },
  ) {
    const unitId = ctx.resolveUnit(dto.unitId);
    const k = await this.connectorInCondo(ctx.condominiumId, dto.connectorId);
    if (!k.charger.enabled) throw new BadRequestException('El cargador está deshabilitado');
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(startsAt.getTime() + dto.durationMinutes * 60_000);
    if (startsAt.getTime() < Date.now() - 5 * 60_000) throw new BadRequestException('No se puede reservar en el pasado');
    if (startsAt.getTime() > Date.now() + 14 * 86_400_000) throw new BadRequestException('Se puede reservar hasta con 14 días de anticipación');

    const r = await this.prisma.$transaction(
      async (tx) => {
        const overlap = await tx.chargerReservation.count({
          where: { connectorId: k.id, status: 'BOOKED', startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
        });
        if (overlap) throw new ConflictException('Ese horario ya está reservado en este cargador');
        const mineOverlap = await tx.chargerReservation.count({
          where: { unitId, status: 'BOOKED', startsAt: { lt: endsAt }, endsAt: { gt: startsAt } },
        });
        if (mineOverlap) throw new ConflictException('Tu unidad ya tiene una reserva en ese horario');
        return tx.chargerReservation.create({
          data: {
            condominiumId: ctx.condominiumId,
            connectorId: k.id,
            unitId,
            userId: ctx.userId,
            startsAt,
            endsAt,
            targetSoc: dto.targetSoc,
            vehicleKind: dto.vehicleKind,
            billing: dto.billing ?? 'EXPENSAS',
            startSoc: dto.startSoc,
            ...(dto.startSoc !== undefined ? this.reservationEstimate(dto.vehicleKind, k.maxPowerKw, dto.startSoc, dto.targetSoc, dto.batteryKwh) : {}),
          },
          include: { connector: { include: { charger: { select: { name: true } } } } },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    await this.audit.log(ctx, 'EV_RESERVATION_CREATED', 'ChargerReservation', r.id);
    return this.toReservation(r);
  }

  /** Turnos ocupados (reservas vigentes y cargas en curso) de un conector en un día de La Paz. */
  async booked(ctx: RequestContext, connectorId: string, date: string): Promise<{ startsAt: string; endsAt: string }[]> {
    const k = await this.connectorInCondo(ctx.condominiumId, connectorId);
    const from = new Date(`${date}T00:00:00-04:00`);
    const to = new Date(from.getTime() + 86_400_000);
    const rows = await this.prisma.chargerReservation.findMany({
      where: { connectorId: k.id, status: 'BOOKED', startsAt: { lt: to }, endsAt: { gt: from } },
      select: { startsAt: true, endsAt: true },
      orderBy: { startsAt: 'asc' },
    });
    return rows.map((r) => ({ startsAt: r.startsAt.toISOString(), endsAt: r.endsAt.toISOString() }));
  }

  /** Estimación guardada con la reserva (`est` del prototipo). */
  private reservationEstimate(kind: VehicleKind, chargerKw: number, startSoc: number, targetSoc: number, batteryKwh?: number) {
    const v = VEHICLE_DEFAULTS[kind];
    const e = chargeTime({ batteryKwh: batteryKwh ?? v.batteryKwh, vehicleKw: v.maxKw, chargerKw, fromSoc: startSoc / 100, toSoc: targetSoc / 100 });
    return { estimatedWh: Math.round(e.kwh * 1000), estimatedMinutes: e.minutes };
  }

  /** Vehículos de las unidades del residente (la administración ve los de la unidad indicada). */
  async vehicles(ctx: RequestContext): Promise<Vehicle[]> {
    const rows = await this.prisma.vehicle.findMany({
      where: { condominiumId: ctx.condominiumId, unitId: { in: ctx.unitIds } },
      orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((v) => ({ id: v.id, unitId: v.unitId, kind: v.kind, name: v.name, plate: v.plate, batteryKwh: v.batteryKwh, maxKw: v.maxKw }));
  }

  /** «Seguir hasta 100 %» / «Parar en 80 %» y los interruptores de aviso de `sesBig`. */
  async updateSession(ctx: RequestContext, id: string, dto: { targetSoc?: number; notify80?: boolean; notifyEnd?: boolean }) {
    const s = await this.prisma.chargeSession.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: sessionInclude });
    if (!s) throw new NotFoundException();
    if (s.unitId) ctx.assertUnitAccess(s.unitId);
    if (s.status !== 'PENDING' && s.status !== 'ACTIVE') throw new BadRequestException('La carga ya finalizó');
    const updated = await this.prisma.chargeSession.update({
      where: { id },
      data: { targetSoc: dto.targetSoc, notify80: dto.notify80, notifyEnd: dto.notifyEnd },
      include: sessionInclude,
    });
    await this.audit.log(ctx, 'EV_SESSION_UPDATED', 'ChargeSession', id, dto);
    const out = toSession(updated);
    this.realtime.toCondominium(ctx.condominiumId, RealtimeEvent.SESSION_UPDATED, out);
    // Si ya alcanzó el nuevo objetivo («Parar en 80 %» con 85 %), se detiene.
    if (dto.targetSoc !== undefined && s.status === 'ACTIVE' && s.soc !== null && s.soc >= dto.targetSoc) {
      await this.ocpp.remoteStop(s.connector.charger.chargePointId, s.transactionId).catch((e) =>
        this.logger.warn(`No se pudo detener al objetivo: ${(e as Error).message}`),
      );
    }
    return out;
  }

  async cancelReservation(ctx: RequestContext, id: string) {
    const r = await this.prisma.chargerReservation.findFirst({
      where: { id, condominiumId: ctx.condominiumId },
      include: { connector: { include: { charger: true } } },
    });
    if (!r) throw new NotFoundException();
    ctx.assertUnitAccess(r.unitId);
    if (r.status !== 'BOOKED') throw new BadRequestException('La reserva ya no está activa');
    const updated = await this.prisma.chargerReservation.update({
      where: { id },
      data: { status: 'CANCELLED' },
      include: { connector: { include: { charger: { select: { name: true } } } } },
    });
    if (r.ocppSent) {
      await this.ocpp.cancelReservation(r.connector.charger.chargePointId, r.ocppReservationId).catch(() => undefined);
    }
    await this.audit.log(ctx, 'EV_RESERVATION_CANCELLED', 'ChargerReservation', id);
    return this.toReservation(updated);
  }

  async sessions(ctx: RequestContext, q: { mine?: boolean; active?: boolean }) {
    const rows = await this.prisma.chargeSession.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(q.mine || !ctx.isStaff ? { unitId: { in: ctx.unitIds } } : {}),
        ...(q.active ? { status: { in: ['PENDING', 'ACTIVE'] } } : {}),
      },
      include: sessionInclude,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map(toSession);
  }

  async session(ctx: RequestContext, id: string) {
    const s = await this.prisma.chargeSession.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: sessionInclude });
    if (!s) throw new NotFoundException();
    if (s.unitId) ctx.assertUnitAccess(s.unitId);
    return toSession(s);
  }

  /** Inicio remoto desde la app: valida, crea la sesión PENDING y envía RemoteStartTransaction. */
  async start(
    ctx: RequestContext,
    dto: {
      connectorId: string;
      targetSoc: number;
      billing: ChargeBilling;
      vehicleKind: VehicleKind;
      reservationId?: string;
      unitId?: string;
      vehicleLabel?: string;
      batteryKwh?: number;
      startSoc?: number;
      priority?: number;
    },
  ) {
    const k = await this.connectorInCondo(ctx.condominiumId, dto.connectorId);
    // Cargador privado: el costo se asigna siempre a la unidad propietaria; otra unidad no puede usarlo.
    const ownerUnitId = k.charger.ownerUnitId;
    let unitId: string;
    if (ownerUnitId) {
      if (!ctx.isStaff && !ctx.unitIds.includes(ownerUnitId)) throw new ConflictException('Es un cargador privado de otra unidad');
      unitId = ownerUnitId;
    } else {
      unitId = ctx.resolveUnit(dto.unitId);
      if (!(await this.prisma.unit.count({ where: { id: unitId, condominiumId: ctx.condominiumId } }))) {
        throw new NotFoundException('Unidad no encontrada');
      }
    }
    if (dto.startSoc !== undefined && dto.targetSoc <= dto.startSoc) {
      throw new BadRequestException('El objetivo debe superar la batería inicial.');
    }
    const rules = await this.rules(ctx.condominiumId);
    if (!k.charger.enabled) throw new BadRequestException('El cargador está deshabilitado');
    if (k.charger.status === 'OFFLINE') throw new BadRequestException('El cargador está sin conexión');
    if (!['AVAILABLE', 'PREPARING', 'RESERVED'].includes(k.status)) {
      throw new ConflictException('El conector no está libre');
    }

    const now = new Date();
    const tariff = await this.activeTariff(ctx.condominiumId);
    const centsPerKwh = this.priceAt(tariff, now);

    if (dto.billing === 'WALLET') {
      const lots = await this.walletAvailableAt(unitId, localHour(now));
      if (lots.reduce((s, l) => s + (l.remainingWh ?? 0), 0) <= 0) {
        throw new BadRequestException('No tenés saldo de kWh disponible para este horario. Comprá un pack o elegí otro medio de pago.');
      }
    }

    const session = await this.prisma.$transaction(
      async (tx) => {
        const busy = await tx.chargeSession.count({ where: { connectorId: k.id, status: { in: ['PENDING', 'ACTIVE'] } } });
        if (busy) throw new ConflictException('El conector ya tiene una carga en curso');
        const unitBusy = await tx.chargeSession.count({ where: { unitId, status: { in: ['PENDING', 'ACTIVE'] } } });
        if (!canStartAnother(unitBusy, rules)) {
          throw new ConflictException(
            rules.maxActiveSessionsPerUnit <= 1
              ? 'Tu unidad ya tiene una carga en curso'
              : `La unidad alcanzó el máximo de ${rules.maxActiveSessionsPerUnit} cargas simultáneas`,
          );
        }

        // Reservas de otras unidades que ocupan el conector ahora o en los próximos 30 min.
        const blocking = await tx.chargerReservation.findFirst({
          where: {
            connectorId: k.id,
            status: 'BOOKED',
            unitId: { not: unitId },
            startsAt: { lt: new Date(now.getTime() + 30 * 60_000) },
            endsAt: { gt: now },
          },
        });
        if (blocking) throw new ConflictException('El cargador está reservado por otra unidad en este horario');

        let reservationId: string | null = null;
        const own = await tx.chargerReservation.findFirst({
          where: {
            connectorId: k.id,
            unitId,
            status: 'BOOKED',
            startsAt: { lt: new Date(now.getTime() + 30 * 60_000) },
            endsAt: { gt: now },
            ...(dto.reservationId ? { id: dto.reservationId } : {}),
          },
        });
        if (own) {
          reservationId = own.id;
          await tx.chargerReservation.update({ where: { id: own.id }, data: { status: 'USED' } });
        }

        return tx.chargeSession.create({
          data: {
            condominiumId: ctx.condominiumId,
            connectorId: k.id,
            unitId,
            userId: ctx.userId,
            reservationId,
            tariffId: tariff.id,
            idTag: randomBytes(8).toString('hex').toUpperCase(),
            billing: dto.billing,
            vehicleKind: dto.vehicleKind,
            targetSoc: dto.targetSoc,
            centsPerKwh,
            vehicleLabel: dto.vehicleLabel,
            batteryKwh: dto.batteryKwh,
            startSoc: dto.startSoc,
            soc: dto.startSoc,
            priority: ctx.isStaff ? (dto.priority ?? 1) : 1,
          },
          include: sessionInclude,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    try {
      const r = await this.ocpp.remoteStart(k.charger.chargePointId, k.connectorNumber, session.idTag);
      if (r.status !== 'Accepted') throw new ConflictException(`El cargador rechazó el inicio (${r.status})`);
    } catch (e) {
      await this.prisma.chargeSession.update({
        where: { id: session.id },
        data: { status: 'FAILED', stopReason: (e as Error).message, endedAt: new Date() },
      });
      if (session.reservationId) {
        await this.prisma.chargerReservation.update({ where: { id: session.reservationId }, data: { status: 'BOOKED' } });
      }
      throw e;
    }
    await this.audit.log(ctx, 'EV_SESSION_REQUESTED', 'ChargeSession', session.id, { connectorId: k.id, billing: dto.billing });
    const out = toSession(session);
    this.realtime.toCondominium(ctx.condominiumId, RealtimeEvent.SESSION_UPDATED, out);
    return out;
  }

  async stop(ctx: RequestContext, id: string) {
    const s = await this.prisma.chargeSession.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: sessionInclude });
    if (!s) throw new NotFoundException();
    if (s.unitId) ctx.assertUnitAccess(s.unitId);
    if (s.status === 'PENDING') {
      const updated = await this.prisma.chargeSession.update({
        where: { id },
        data: { status: 'CANCELLED', endedAt: new Date(), stopReason: 'Cancelada por el usuario' },
        include: sessionInclude,
      });
      return toSession(updated);
    }
    if (s.status !== 'ACTIVE') throw new BadRequestException('La carga ya finalizó');
    await this.ocpp.remoteStop(s.connector.charger.chargePointId, s.transactionId);
    await this.audit.log(ctx, 'EV_SESSION_STOP_REQUESTED', 'ChargeSession', id);
    return toSession(s);
  }

  // ------------------------------------------------------------------
  // Eventos del gateway OCPP
  // ------------------------------------------------------------------

  async authenticateCharger(chargePointId: string, password?: string) {
    const c = await this.prisma.charger.findUnique({ where: { chargePointId } });
    if (!c) return { accepted: false };
    if (!c.authKeyHash) return { accepted: true };
    return { accepted: !!password && (await bcrypt.compare(password, c.authKeyHash)) };
  }

  async onBoot(dto: { chargePointId: string; vendor?: string; model?: string; serialNumber?: string; firmware?: string }) {
    const c = await this.prisma.charger.findUnique({ where: { chargePointId: dto.chargePointId } });
    if (!c) return { status: 'Rejected', interval: 300 };
    const updated = await this.prisma.charger.update({
      where: { id: c.id },
      data: {
        vendor: dto.vendor ?? c.vendor,
        model: dto.model ?? c.model,
        serialNumber: dto.serialNumber ?? c.serialNumber,
        firmware: dto.firmware ?? c.firmware,
        status: c.enabled ? 'AVAILABLE' : 'UNAVAILABLE',
        lastHeartbeatAt: new Date(),
      },
      include: chargerInclude,
    });
    this.realtime.toCondominium(c.condominiumId, RealtimeEvent.CHARGER_STATUS, toCharger(updated));
    return { status: 'Accepted', interval: 300 };
  }

  async onHeartbeat(chargePointId: string) {
    await this.prisma.charger.updateMany({ where: { chargePointId }, data: { lastHeartbeatAt: new Date() } });
    return { ok: true };
  }

  async onDisconnected(chargePointId: string) {
    const c = await this.prisma.charger.update({
      where: { chargePointId },
      data: { status: 'OFFLINE' },
      include: chargerInclude,
    }).catch(() => null);
    if (c) this.realtime.toCondominium(c.condominiumId, RealtimeEvent.CHARGER_STATUS, toCharger(c));
    return { ok: true };
  }

  async onStatus(dto: { chargePointId: string; connectorId: number; status: string; errorCode?: string; info?: string }) {
    const c = await this.prisma.charger.findUnique({ where: { chargePointId: dto.chargePointId } });
    if (!c) return { ok: false };
    const map: Record<string, Prisma.ConnectorUpdateInput['status']> = {
      Available: 'AVAILABLE',
      Preparing: 'PREPARING',
      Charging: 'CHARGING',
      SuspendedEV: 'SUSPENDED',
      SuspendedEVSE: 'SUSPENDED',
      Finishing: 'FINISHING',
      Reserved: 'RESERVED',
      Unavailable: 'UNAVAILABLE',
      Faulted: 'FAULTED',
    };
    const status = map[dto.status] ?? 'UNAVAILABLE';

    if (dto.connectorId === 0) {
      await this.prisma.charger.update({
        where: { id: c.id },
        data: {
          status: status === 'FAULTED' ? 'FAULTED' : status === 'UNAVAILABLE' ? 'UNAVAILABLE' : 'AVAILABLE',
          lastHeartbeatAt: new Date(),
        },
      });
    } else {
      await this.prisma.connector.updateMany({
        where: { chargerId: c.id, connectorNumber: dto.connectorId },
        data: { status, errorCode: dto.errorCode && dto.errorCode !== 'NoError' ? dto.errorCode : null },
      });
      const connectors = await this.prisma.connector.findMany({ where: { chargerId: c.id } });
      const chargerStatus = connectors.every((k) => k.status === 'FAULTED')
        ? 'FAULTED'
        : connectors.some((k) => k.status === 'AVAILABLE')
          ? 'AVAILABLE'
          : connectors.some((k) => ['CHARGING', 'SUSPENDED', 'PREPARING', 'FINISHING'].includes(k.status))
            ? 'OCCUPIED'
            : 'UNAVAILABLE';
      await this.prisma.charger.update({ where: { id: c.id }, data: { status: chargerStatus, lastHeartbeatAt: new Date() } });
    }

    if (status === 'FAULTED') await this.openFaultTicket(c.id, dto.connectorId, dto.errorCode, dto.info);
    if (status === 'AVAILABLE' && dto.connectorId > 0) await this.closeIdle(c.id, dto.connectorId);

    const full = await this.prisma.charger.findUniqueOrThrow({ where: { id: c.id }, include: chargerInclude });
    this.realtime.toCondominium(c.condominiumId, RealtimeEvent.CHARGER_STATUS, toCharger(full));
    return { ok: true };
  }

  /**
   * Falla de cargador → orden de trabajo correctiva sobre el activo del cargador (una abierta por cargador).
   * `manual` = informada por el operador; si no, la generó el StatusNotification OCPP.
   */
  private async openFaultTicket(chargerId: string, connectorNumber: number, errorCode?: string, info?: string, manual = false) {
    const c = await this.prisma.charger.findUniqueOrThrow({ where: { id: chargerId } });
    const asset = await this.prisma.asset.upsert({
      where: { chargerId },
      create: {
        condominiumId: c.condominiumId,
        code: `EV-${c.id}`,
        name: `Cargador ${c.name}`,
        category: 'Movilidad',
        location: c.location ?? 'Por asignar',
        periodDays: 180,
        status: 'MAINTENANCE',
        chargerId,
      },
      update: { status: 'MAINTENANCE' },
    });
    const open = await this.prisma.maintenanceTicket.findFirst({
      where: { chargerId, source: 'CHARGER_FAULT', status: { in: ['OPEN', 'IN_PROGRESS'] } },
    });
    if (open) {
      if (open.assetId !== asset.id) {
        return this.prisma.maintenanceTicket.update({ where: { id: open.id }, data: { assetId: asset.id } });
      }
      return open;
    }
    const t = await this.prisma.$transaction(async (tx) => {
      return tx.maintenanceTicket.create({
        data: {
          condominiumId: c.condominiumId,
          number: await nextTicketNumber(tx, c.condominiumId),
          chargerId,
          assetId: asset.id,
          source: 'CHARGER_FAULT',
          kind: 'CORRECTIVE',
          priority: 'HIGH',
          title: manual ? (info ?? 'Falla reportada por el operador') : `Falla en cargador ${c.name}`,
          description: manual
            ? `${info ?? 'Falla reportada por el operador'}. Informada desde Movilidad eléctrica.`
            : `Conector ${connectorNumber}: ${errorCode ?? 'sin código'}${info ? ' – ' + info : ''}. Generado automáticamente por OCPP.`,
          location: c.location,
        },
      });
    });
    await this.notifications.toRoles(c.condominiumId, ['TECNICO', 'ADMINISTRADOR'], {
      title: 'Falla en cargador',
      body: `${c.name}: ${errorCode ?? 'falla reportada'}`,
      data: { screen: 'maintenance', ticketId: t.id },
    });
    return t;
  }

  /**
   * El conector volvió a estar disponible: termina la ocupación posterior a la última carga y, si la política
   * tiene tarifa por ocupación, la cobra a la unidad pasada la tolerancia.
   */
  private async closeIdle(chargerId: string, connectorNumber: number) {
    const s = await this.prisma.chargeSession.findFirst({
      where: { connector: { chargerId, connectorNumber }, status: 'COMPLETED', endedAt: { not: null }, idleEndedAt: null },
      orderBy: { endedAt: 'desc' },
      include: { connector: { include: { charger: { select: { name: true } } } } },
    });
    if (!s?.endedAt) return;
    const now = new Date();
    const rules = await this.rules(s.condominiumId);
    const fee = idleFee(s.endedAt, now, rules);
    const charged = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.chargeSession.updateMany({
        where: { id: s.id, idleEndedAt: null },
        data: { idleEndedAt: now, idleMinutes: fee.minutes, idleFeeCents: fee.cents },
      });
      if (!claimed.count || fee.cents <= 0 || !s.unitId) return false;
      await this.finance.createCharge(
        s.condominiumId,
        {
          unitId: s.unitId,
          type: 'EV_CHARGING',
          period: `IDLE-${s.id}`,
          description: `Ocupación del cargador ${s.connector.charger.name} después de terminar: ${fee.billableMinutes} min`,
          amountCents: fee.cents,
          dueDate: new Date(now.getTime() + 15 * 86_400_000),
        },
        { condominiumId: s.condominiumId },
        tx,
      );
      return true;
    });
    if (charged && s.unitId) await this.finance.applyCredit(s.unitId);
  }

  async onAuthorize(dto: { chargePointId: string; idTag: string }) {
    const status = await this.idTagStatus(dto.chargePointId, dto.idTag);
    return { status };
  }

  private async idTagStatus(chargePointId: string, idTag: string): Promise<'Accepted' | 'Invalid' | 'Blocked'> {
    const c = await this.prisma.charger.findUnique({ where: { chargePointId } });
    if (!c || !c.enabled) return 'Blocked';
    const pending = await this.prisma.chargeSession.count({ where: { idTag, status: 'PENDING', condominiumId: c.condominiumId } });
    if (pending) return 'Accepted';
    const resident = await this.prisma.unitResident.findFirst({
      where: { rfidTag: idTag, endDate: null, unit: { condominiumId: c.condominiumId } },
    });
    return resident ? 'Accepted' : 'Invalid';
  }

  async onTransactionStarted(dto: { chargePointId: string; connectorId: number; idTag: string; meterStart: number; timestamp: string }) {
    const c = await this.prisma.charger.findUnique({ where: { chargePointId: dto.chargePointId } });
    if (!c) return { transactionId: 0, idTagStatus: 'Invalid' };
    const connector = await this.prisma.connector.findFirst({ where: { chargerId: c.id, connectorNumber: dto.connectorId } });
    if (!connector) return { transactionId: 0, idTagStatus: 'Invalid' };
    const startedAt = new Date(dto.timestamp || Date.now());

    let session = await this.prisma.chargeSession.findFirst({
      where: { idTag: dto.idTag, status: 'PENDING', connectorId: connector.id },
    });

    if (session) {
      session = await this.prisma.chargeSession.update({
        where: { id: session.id },
        data: { status: 'ACTIVE', meterStartWh: dto.meterStart, startedAt },
      });
    } else {
      // Inicio local con tarjeta RFID del residente: se cobra en expensas.
      const resident = await this.prisma.unitResident.findFirst({
        where: { rfidTag: dto.idTag, endDate: null, unit: { condominiumId: c.condominiumId } },
      });
      if (!resident) {
        // OCPP exige devolver un transactionId; se registra la sesión como fallida y el cargador la detendrá.
        const failed = await this.prisma.chargeSession.create({
          data: {
            condominiumId: c.condominiumId,
            connectorId: connector.id,
            idTag: dto.idTag,
            billing: 'EXPENSAS',
            centsPerKwh: 0,
            status: 'FAILED',
            stopReason: 'idTag no reconocido',
            startedAt,
            endedAt: startedAt,
          },
        });
        return { transactionId: failed.transactionId, idTagStatus: 'Invalid' };
      }
      const tariff = await this.activeTariff(c.condominiumId);
      session = await this.prisma.chargeSession.create({
        data: {
          condominiumId: c.condominiumId,
          connectorId: connector.id,
          unitId: resident.unitId,
          userId: resident.userId,
          tariffId: tariff.id,
          idTag: dto.idTag,
          billing: 'EXPENSAS',
          centsPerKwh: this.priceAt(tariff, startedAt),
          status: 'ACTIVE',
          meterStartWh: dto.meterStart,
          startedAt,
        },
      });
    }

    const full = await this.prisma.chargeSession.findUniqueOrThrow({ where: { id: session.id }, include: sessionInclude });
    this.realtime.toCondominium(c.condominiumId, RealtimeEvent.SESSION_UPDATED, toSession(full));
    if (full.userId) {
      await this.notifications.toUsers([full.userId], {
        category: 'ev',
        condominiumId: c.condominiumId,
        title: '⚡ Carga iniciada',
        body: `${c.name} · conector ${dto.connectorId}. Te avisamos al ${full.targetSoc} %.`,
        data: { screen: 'charge', sessionId: full.id },
      });
    }
    return { transactionId: full.transactionId, idTagStatus: 'Accepted' };
  }

  async onMeterValues(dto: { chargePointId: string; transactionId?: number; energyWh?: number; powerW?: number; soc?: number; timestamp?: string }) {
    if (!dto.transactionId) return { ok: true };
    const s = await this.prisma.chargeSession.findUnique({
      where: { transactionId: dto.transactionId },
      include: sessionInclude,
    });
    if (!s || s.status !== 'ACTIVE') return { ok: true };
    const energyWh = dto.energyWh !== undefined && s.meterStartWh !== null ? Math.max(0, dto.energyWh - s.meterStartWh) : s.energyWh;
    const updated = await this.prisma.chargeSession.update({
      where: { id: s.id },
      data: {
        energyWh,
        powerW: dto.powerW ?? s.powerW,
        soc: dto.soc ?? s.soc,
        costCents: energyCostCents(energyWh, s.centsPerKwh),
        meterValues: {
          create: { timestamp: new Date(dto.timestamp ?? Date.now()), energyWh: dto.energyWh, powerW: dto.powerW, soc: dto.soc },
        },
      },
      include: sessionInclude,
    });
    this.realtime.toCondominium(s.condominiumId, RealtimeEvent.SESSION_UPDATED, toSession(updated));

    if (dto.soc !== undefined && s.userId) {
      if (dto.soc >= 80 && !s.notified80) {
        await this.prisma.chargeSession.update({ where: { id: s.id }, data: { notified80: true } });
        if (s.notify80) {
          const veh = s.vehicleKind === 'MOTO' ? 'moto' : 'auto';
          await this.notifications.toUsers([s.userId], {
            category: 'ev',
            condominiumId: s.condominiumId,
            title: 'Tu vehículo llegó al 80 %',
            body: `¡Tu ${veh} llegó al 80 %! Es el punto más rápido: ${whToKwh(energyWh, 1)} kWh, ${formatBs(updated.costCents)}.`,
            data: { screen: 'charge', sessionId: s.id },
          });
        }
      }
      // Objetivo alcanzado → detener automáticamente.
      if (dto.soc >= s.targetSoc && s.targetSoc < 100) {
        await this.ocpp.remoteStop(s.connector.charger.chargePointId, s.transactionId).catch((e) =>
          this.logger.warn(`No se pudo detener al objetivo: ${(e as Error).message}`),
        );
      }
    }
    return { ok: true };
  }

  /** Cierre de transacción: cálculo final y cobro (billetera, expensas o QR). */
  async onTransactionStopped(dto: { chargePointId: string; transactionId: number; meterStop: number; timestamp?: string; reason?: string }) {
    const s = await this.prisma.chargeSession.findUnique({ where: { transactionId: dto.transactionId } });
    if (!s) return { ok: false };
    if (s.status !== 'ACTIVE') return { ok: true };
    const endedAt = new Date(dto.timestamp ?? Date.now());
    const energyWh = Math.max(0, dto.meterStop - (s.meterStartWh ?? dto.meterStop));
    let billedFromWalletWh = 0;

    await this.prisma.$transaction(async (tx) => {
      let remainingWh = energyWh;
      if (s.billing === 'WALLET' && s.unitId && energyWh > 0) {
        const lots = await this.walletAvailableAt(s.unitId, localHour(s.startedAt ?? endedAt), tx);
        for (const lot of lots) {
          if (remainingWh <= 0) break;
          const use = Math.min(remainingWh, lot.remainingWh ?? 0);
          await tx.walletTransaction.update({ where: { id: lot.id }, data: { remainingWh: { decrement: use } } });
          remainingWh -= use;
          billedFromWalletWh += use;
        }
        if (billedFromWalletWh > 0) {
          const wallet = await tx.wallet.update({
            where: { unitId: s.unitId },
            data: { balanceWh: { decrement: billedFromWalletWh } },
          });
          await tx.walletTransaction.create({
            data: {
              walletId: wallet.id,
              type: 'CONSUMPTION',
              energyWh: -billedFromWalletWh,
              chargeSessionId: s.id,
              description: `Carga #${s.transactionId}`,
            },
          });
        }
      }

      // Lo que no cubrió la billetera se cobra en la cuenta de la unidad.
      const cost = energyCostCents(remainingWh, s.centsPerKwh);
      if (s.unitId && cost > 0) {
        await this.finance.createCharge(
          s.condominiumId,
          {
            unitId: s.unitId,
            type: 'EV_CHARGING',
            description: `Carga de vehículo #${s.transactionId}: ${whToKwh(remainingWh)} kWh`,
            amountCents: cost,
            dueDate: s.billing === 'QR_AL_TERMINAR' || s.billing === 'TARJETA_AL_TERMINAR' ? endedAt : new Date(endedAt.getTime() + 15 * 86_400_000),
            chargeSessionId: s.id,
          },
          { condominiumId: s.condominiumId, userId: s.userId },
          tx,
        );
      }

      await tx.chargeSession.update({
        where: { id: s.id },
        data: {
          status: 'COMPLETED',
          meterStopWh: dto.meterStop,
          energyWh,
          costCents: energyCostCents(energyWh, s.centsPerKwh),
          endedAt,
          stopReason: s.stopReason ?? dto.reason ?? null,
          powerW: 0,
        },
      });
    });

    if (s.unitId) await this.finance.applyCredit(s.unitId);
    // EcoResidente (fase 12): la carga cuenta sola como movilidad eléctrica del residente.
    await this.eco.fromChargeSession(s.id);
    const full = await this.prisma.chargeSession.findUniqueOrThrow({ where: { id: s.id }, include: sessionInclude });
    this.realtime.toCondominium(s.condominiumId, RealtimeEvent.SESSION_UPDATED, toSession(full));
    if (s.userId && s.notifyEnd) {
      const walletTxt = billedFromWalletWh > 0 ? ` (${whToKwh(billedFromWalletWh)} kWh de tu bolsa)` : '';
      await this.notifications.toUsers([s.userId], {
        category: 'ev',
        condominiumId: s.condominiumId,
        title: '✅ Carga concluida',
        body: `${whToKwh(energyWh)} kWh · ${formatBs(full.costCents)}${walletTxt}. Liberá el espacio, por favor.`,
        data: { screen: 'charge', sessionId: s.id },
      });
    }
    return { ok: true };
  }

  // ------------------------------------------------------------------
  // Tareas programadas
  // ------------------------------------------------------------------

  @Cron(CronExpression.EVERY_MINUTE)
  async housekeeping() {
    const now = new Date();
    // Sesiones que el cargador nunca inició.
    await this.prisma.chargeSession.updateMany({
      where: { status: 'PENDING', createdAt: { lt: new Date(now.getTime() - 3 * 60_000) } },
      data: { status: 'FAILED', stopReason: 'El vehículo no inició la carga a tiempo', endedAt: now },
    });

    // Duración máxima por sesión (política del condominio): se detiene la carga.
    const active = await this.prisma.chargeSession.findMany({
      where: { status: 'ACTIVE', startedAt: { not: null } },
      include: { connector: { include: { charger: { select: { chargePointId: true } } } } },
    });
    const rulesByCondo = new Map<string, PolicyRules>();
    const rulesOf = async (id: string) => {
      if (!rulesByCondo.has(id)) rulesByCondo.set(id, await this.rules(id));
      return rulesByCondo.get(id)!;
    };
    for (const s of active) {
      const rules = await rulesOf(s.condominiumId);
      if (!exceedsMaxDuration(s.startedAt, now, rules) || s.stopReason) continue;
      await this.prisma.chargeSession.update({ where: { id: s.id }, data: { stopReason: `Duración máxima de ${rules.maxSessionMinutes} min` } });
      await this.ocpp.remoteStop(s.connector.charger.chargePointId, s.transactionId).catch(() => undefined);
      if (s.userId) {
        await this.notifications.toUsers([s.userId], {
          category: 'ev',
          condominiumId: s.condominiumId,
          title: 'Carga detenida',
          body: `Se alcanzó la duración máxima de ${rules.maxSessionMinutes} min por sesión.`,
          data: { screen: 'charge', sessionId: s.id },
        });
      }
    }

    // Enviar ReserveNow 5 minutos antes del inicio.
    const toSend = await this.prisma.chargerReservation.findMany({
      where: { status: 'BOOKED', ocppSent: false, startsAt: { lte: new Date(now.getTime() + 5 * 60_000) } },
      include: { connector: { include: { charger: true } } },
    });
    for (const r of toSend) {
      try {
        await this.ocpp.reserveNow(
          r.connector.charger.chargePointId,
          r.connector.connectorNumber,
          r.ocppReservationId,
          `RES${r.ocppReservationId}`.slice(0, 20),
          reservationExpiry(r.startsAt, await rulesOf(r.condominiumId)),
        );
      } catch {
        /* el cargador puede no soportar ReserveNow: la reserva sigue protegida por la API */
      }
      await this.prisma.chargerReservation.update({ where: { id: r.id }, data: { ocppSent: true } });
    }

    // Reservas no utilizadas: vencen pasada la tolerancia de la política del condominio.
    const late = await this.prisma.chargerReservation.findMany({
      where: { status: 'BOOKED', startsAt: { lt: now } },
      include: { connector: { include: { charger: true } } },
    });
    for (const r of late) {
      if (reservationExpiry(r.startsAt, await rulesOf(r.condominiumId)) > now) continue;
      await this.prisma.chargerReservation.update({ where: { id: r.id }, data: { status: 'EXPIRED' } });
      if (r.ocppSent) await this.ocpp.cancelReservation(r.connector.charger.chargePointId, r.ocppReservationId).catch(() => undefined);
      await this.notifications.toUnit(r.unitId, {
        category: 'ev',
        condominiumId: r.condominiumId,
        title: 'Reserva de carga vencida',
        body: `No se usó la reserva en ${r.connector.charger.name}. El cargador quedó libre.`,
        data: { screen: 'charge' },
      });
    }

    // Cargadores sin latido por más de 15 minutos.
    await this.prisma.charger.updateMany({
      where: { status: { not: 'OFFLINE' }, lastHeartbeatAt: { lt: new Date(now.getTime() - 15 * 60_000) } },
      data: { status: 'OFFLINE' },
    });
  }
}
