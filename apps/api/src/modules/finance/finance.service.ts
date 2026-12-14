import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ChargeType, PaymentMethod, Prisma } from '@prisma/client';
import { formatBs, LABELS, RealtimeEvent, type Charge, type Payment } from '@condominio360/shared';
import { AuditService, type AuditActor } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

type Tx = Prisma.TransactionClient;

const chargeInclude = { unit: { select: { code: true } } } satisfies Prisma.ChargeInclude;
const paymentInclude = {
  unit: { select: { code: true } },
  receipt: true,
  createdBy: { select: { fullName: true } },
} satisfies Prisma.PaymentInclude;

export function toCharge(c: Prisma.ChargeGetPayload<{ include: typeof chargeInclude }>): Charge {
  return {
    id: c.id,
    unitId: c.unitId,
    unitCode: c.unit.code,
    type: c.type,
    description: c.description,
    period: c.period,
    amountCents: c.amountCents,
    paidCents: c.paidCents,
    dueDate: c.dueDate.toISOString(),
    status: c.status,
    createdAt: c.createdAt.toISOString(),
  };
}

export function toPayment(p: Prisma.PaymentGetPayload<{ include: typeof paymentInclude }>, publicUrl: string): Payment {
  return {
    id: p.id,
    unitId: p.unitId,
    unitCode: p.unit.code,
    amountCents: p.amountCents,
    method: p.method,
    status: p.status,
    reference: p.reference,
    receiptUrl: p.receipt ? `${publicUrl}/api/v1/files/${p.receipt.id}` : null,
    paidAt: p.paidAt.toISOString(),
    confirmedAt: p.confirmedAt?.toISOString() ?? null,
    rejectionReason: p.rejectionReason,
    createdByName: p.createdBy?.fullName,
  };
}

/** Último día válido del mes para un día de vencimiento dado. */
function dueDateFor(period: string, day: number) {
  const [y, m] = period.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  // 23:59 hora de Bolivia (UTC-4) = 03:59 UTC del día siguiente
  return new Date(Date.UTC(y, m - 1, Math.min(day, last), 27, 59));
}

@Injectable()
export class FinanceService {
  private readonly logger = new Logger('Finance');
  readonly chargeInclude = chargeInclude;
  readonly paymentInclude = paymentInclude;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  /** Saldo = Σ cargos vigentes − Σ pagos confirmados (negativo = saldo a favor). */
  async balances(condominiumId: string, unitIds?: string[]) {
    const unitFilter = unitIds ? { unitId: { in: unitIds } } : {};
    const [charges, payments] = await Promise.all([
      this.prisma.charge.groupBy({
        by: ['unitId'],
        where: { condominiumId, status: { not: 'VOID' }, ...unitFilter },
        _sum: { amountCents: true },
      }),
      this.prisma.payment.groupBy({
        by: ['unitId'],
        where: { condominiumId, status: 'CONFIRMED', ...unitFilter },
        _sum: { amountCents: true },
      }),
    ]);
    const map = new Map<string, number>();
    for (const c of charges) map.set(c.unitId, c._sum.amountCents ?? 0);
    for (const p of payments) map.set(p.unitId, (map.get(p.unitId) ?? 0) - (p._sum.amountCents ?? 0));
    return map;
  }

  async createCharge(
    condominiumId: string,
    data: { unitId: string; type: ChargeType; description: string; amountCents: number; dueDate: Date; period?: string | null; chargeSessionId?: string },
    actor: AuditActor | null,
    tx?: Tx,
  ) {
    const db = tx ?? this.prisma;
    if (data.amountCents <= 0) throw new BadRequestException('El importe debe ser mayor a cero');
    const charge = await db.charge.create({
      data: { condominiumId, ...data },
      include: chargeInclude,
    });
    await this.audit.log(actor, 'CHARGE_CREATED', 'Charge', charge.id, { type: data.type, amountCents: data.amountCents });
    if (!tx) await this.applyCredit(data.unitId);
    return toCharge(charge);
  }

  /** Emite la expensa del periodo (AAAA-MM) a cada unidad según su coeficiente. */
  async emitMonthly(condominiumId: string, period: string, actor: AuditActor | null) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new BadRequestException('Periodo inválido, usar AAAA-MM');
    const condo = await this.prisma.condominium.findUniqueOrThrow({ where: { id: condominiumId } });
    if (condo.monthlyBudgetCents <= 0) {
      throw new BadRequestException('Configurá el presupuesto mensual antes de emitir expensas');
    }
    const units = await this.prisma.unit.findMany({ where: { condominiumId } });
    const dueDate = dueDateFor(period, condo.dueDay);
    let created = 0;
    let skipped = 0;
    for (const u of units) {
      const amount = Math.round(condo.monthlyBudgetCents * Number(u.coefficient));
      if (amount <= 0) {
        skipped++;
        continue;
      }
      try {
        await this.prisma.charge.create({
          data: {
            condominiumId,
            unitId: u.id,
            type: 'EXPENSA',
            period,
            description: `Expensa ${period}`,
            amountCents: amount,
            dueDate,
          },
        });
        created++;
        await this.applyCredit(u.id);
        await this.notifications.toUnit(u.id, {
          condominiumId,
          title: 'Nueva expensa emitida',
          body: `Expensa ${period}: ${formatBs(amount)}. Vence el ${dueDate.toISOString().slice(0, 10)}.`,
          data: { screen: 'payments' },
        });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') skipped++;
        else throw e;
      }
    }
    await this.audit.log(actor ?? { condominiumId }, 'EXPENSAS_EMITTED', 'Condominium', condominiumId, { period, created, skipped });
    return { created, skipped };
  }

  async statement(ctx: RequestContext, unitId: string) {
    ctx.assertUnitAccess(unitId);
    const unit = await this.prisma.unit.findFirst({ where: { id: unitId, condominiumId: ctx.condominiumId } });
    if (!unit) throw new NotFoundException('Unidad no encontrada');
    const [charges, payments, bal] = await Promise.all([
      this.prisma.charge.findMany({
        where: { unitId, status: { not: 'VOID' } },
        include: chargeInclude,
        orderBy: { dueDate: 'desc' },
        take: 200,
      }),
      this.prisma.payment.findMany({ where: { unitId }, include: paymentInclude, orderBy: { paidAt: 'desc' }, take: 100 }),
      this.balances(ctx.condominiumId, [unitId]),
    ]);
    const now = new Date();
    const overdueCents = charges
      .filter((c) => c.status !== 'PAID' && c.dueDate < now)
      .reduce((s, c) => s + c.amountCents - c.paidCents, 0);
    return {
      unit: { id: unit.id, code: unit.code },
      balanceCents: bal.get(unitId) ?? 0,
      overdueCents,
      charges: charges.map(toCharge),
      payments: payments.map((p) => toPayment(p, process.env.PUBLIC_URL ?? '')),
    };
  }

  async createPayment(
    ctx: RequestContext,
    dto: { unitId?: string; amountCents: number; method: PaymentMethod; reference?: string; receiptFileId?: string },
  ) {
    const unitId = ctx.resolveUnit(dto.unitId);
    if ((dto.method === 'CASH' || dto.method === 'CARD') && !ctx.isFinance) {
      throw new BadRequestException('Los pagos en efectivo o tarjeta los registra la administración');
    }
    const payment = await this.prisma.payment.create({
      data: {
        condominiumId: ctx.condominiumId,
        unitId,
        amountCents: dto.amountCents,
        method: dto.method,
        reference: dto.reference,
        receiptFileId: dto.receiptFileId,
        createdById: ctx.userId,
      },
      include: paymentInclude,
    });
    await this.audit.log(ctx, 'PAYMENT_REPORTED', 'Payment', payment.id, { amountCents: dto.amountCents, method: dto.method });
    // Pagos registrados por el personal en caja quedan confirmados.
    if (ctx.isFinance && (dto.method === 'CASH' || dto.method === 'CARD')) {
      return this.confirmPayment(ctx, payment.id);
    }
    await this.notifications.toRoles(ctx.condominiumId, ['CONTADOR', 'ADMINISTRADOR'], {
      title: 'Pago por confirmar',
      body: `Unidad ${payment.unit.code}: ${formatBs(dto.amountCents)} (${LABELS.paymentMethod[dto.method]})`,
      data: { screen: 'finance', paymentId: payment.id },
    });
    return toPayment(payment, process.env.PUBLIC_URL ?? '');
  }

  async confirmPayment(actor: AuditActor & { condominiumId: string }, paymentId: string, providerTxId?: string) {
    const p = await this.prisma.payment.findFirst({ where: { id: paymentId, condominiumId: actor.condominiumId } });
    if (!p) throw new NotFoundException('Pago no encontrado');
    if (p.status !== 'PENDING') throw new BadRequestException('El pago ya fue procesado');
    await this.prisma.payment.update({
      where: { id: p.id },
      data: { status: 'CONFIRMED', confirmedAt: new Date(), confirmedById: actor.userId ?? null, providerTxId },
    });
    await this.applyCredit(p.unitId);
    await this.audit.log(actor, 'PAYMENT_CONFIRMED', 'Payment', p.id, { amountCents: p.amountCents });
    await this.notifications.toUnit(p.unitId, {
      condominiumId: p.condominiumId,
      title: 'Pago confirmado',
      body: `Recibimos tu pago de ${formatBs(p.amountCents)}. ¡Gracias!`,
      data: { screen: 'payments' },
    });
    const full = await this.prisma.payment.findUniqueOrThrow({ where: { id: p.id }, include: paymentInclude });
    const dto = toPayment(full, process.env.PUBLIC_URL ?? '');
    this.realtime.toCondominium(p.condominiumId, RealtimeEvent.PAYMENT_UPDATED, dto);
    return dto;
  }

  async rejectPayment(ctx: RequestContext, paymentId: string, reason: string) {
    const p = await this.prisma.payment.findFirst({ where: { id: paymentId, condominiumId: ctx.condominiumId } });
    if (!p) throw new NotFoundException('Pago no encontrado');
    if (p.status !== 'PENDING') throw new BadRequestException('El pago ya fue procesado');
    const updated = await this.prisma.payment.update({
      where: { id: p.id },
      data: { status: 'REJECTED', rejectionReason: reason, confirmedById: ctx.userId, confirmedAt: new Date() },
      include: paymentInclude,
    });
    await this.audit.log(ctx, 'PAYMENT_REJECTED', 'Payment', p.id, { reason });
    await this.notifications.toUnit(p.unitId, {
      condominiumId: p.condominiumId,
      title: 'Pago observado',
      body: `Tu pago de ${formatBs(p.amountCents)} fue observado: ${reason}`,
      data: { screen: 'payments' },
    });
    return toPayment(updated, process.env.PUBLIC_URL ?? '');
  }

  /**
   * Imputa el saldo disponible de los pagos confirmados a los cargos pendientes,
   * del más antiguo al más reciente.
   */
  async applyCredit(unitId: string) {
    await this.prisma.$transaction(async (tx) => {
      const payments = await tx.payment.findMany({
        where: { unitId, status: 'CONFIRMED' },
        include: { allocations: true },
        orderBy: { paidAt: 'asc' },
      });
      const available = payments
        .map((p) => ({ id: p.id, left: p.amountCents - p.allocations.reduce((s, a) => s + a.amountCents, 0) }))
        .filter((p) => p.left > 0);
      if (available.length === 0) return;
      const charges = await tx.charge.findMany({
        where: { unitId, status: { in: ['PENDING', 'PARTIAL'] } },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
      });
      for (const c of charges) {
        let due = c.amountCents - c.paidCents;
        for (const p of available) {
          if (due <= 0) break;
          if (p.left <= 0) continue;
          const amt = Math.min(due, p.left);
          await tx.paymentAllocation.upsert({
            where: { paymentId_chargeId: { paymentId: p.id, chargeId: c.id } },
            create: { paymentId: p.id, chargeId: c.id, amountCents: amt },
            update: { amountCents: { increment: amt } },
          });
          p.left -= amt;
          due -= amt;
        }
        const paid = c.amountCents - due;
        if (paid !== c.paidCents) {
          await tx.charge.update({
            where: { id: c.id },
            data: { paidCents: paid, status: due <= 0 ? 'PAID' : paid > 0 ? 'PARTIAL' : 'PENDING' },
          });
        }
      }
    });
  }

  /** Webhook de la pasarela: confirma el pago QR cuya referencia coincide. */
  async handleWebhook(provider: string, body: { reference?: string; amountCents?: number; providerTxId?: string; status?: string }) {
    if (body.status !== 'PAID' || !body.reference) return { ok: true, ignored: true };
    const p = await this.prisma.payment.findFirst({
      where: { reference: body.reference, status: 'PENDING', method: 'QR' },
    });
    if (!p) return { ok: true, ignored: true };
    if (body.amountCents !== undefined && body.amountCents !== p.amountCents) {
      this.logger.warn(`Webhook ${provider}: importe distinto para ${body.reference}`);
      return { ok: false, reason: 'amount_mismatch' };
    }
    await this.prisma.payment.update({ where: { id: p.id }, data: { provider } });
    await this.confirmPayment({ condominiumId: p.condominiumId }, p.id, body.providerTxId);
    return { ok: true };
  }

  // ---------------- Tareas programadas ----------------

  /** Día 1 de cada mes, 06:00 (hora de Bolivia): emisión automática donde esté habilitada. */
  @Cron('0 6 1 * *', { timeZone: 'America/La_Paz' })
  async autoEmit() {
    const now = new Date();
    const period = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' })
      .format(now)
      .slice(0, 7);
    const condos = await this.prisma.condominium.findMany({ where: { autoEmitExpensas: true, monthlyBudgetCents: { gt: 0 } } });
    for (const c of condos) {
      try {
        await this.emitMonthly(c.id, period, null);
      } catch (e) {
        this.logger.error(`Emisión automática falló en ${c.name}: ${(e as Error).message}`);
      }
    }
  }

  /** Diario 02:00: aplica recargo por mora (una sola vez por cargo) según el reglamento del condominio. */
  @Cron('0 2 * * *', { timeZone: 'America/La_Paz' })
  async applyLateFees() {
    const condos = await this.prisma.condominium.findMany({ where: { lateFeePercent: { gt: 0 } } });
    for (const c of condos) {
      const limit = new Date(Date.now() - c.graceDays * 86_400_000);
      const overdue = await this.prisma.charge.findMany({
        where: {
          condominiumId: c.id,
          status: { in: ['PENDING', 'PARTIAL'] },
          type: { in: ['EXPENSA', 'EXTRAORDINARIA'] },
          dueDate: { lt: limit },
          lateFees: { none: {} },
        },
      });
      for (const ch of overdue) {
        const fee = Math.round(((ch.amountCents - ch.paidCents) * c.lateFeePercent) / 100);
        if (fee <= 0) continue;
        await this.prisma.charge.create({
          data: {
            condominiumId: c.id,
            unitId: ch.unitId,
            type: 'RECARGO_MORA',
            period: `MORA-${ch.id}`,
            parentId: ch.id,
            description: `Recargo por mora: ${ch.description}`,
            amountCents: fee,
            dueDate: new Date(),
          },
        });
        await this.notifications.toUnit(ch.unitId, {
          condominiumId: c.id,
          title: 'Recargo por mora',
          body: `Se aplicó un recargo de ${formatBs(fee)} por ${ch.description}.`,
          data: { screen: 'payments' },
        });
      }
    }
  }
}
