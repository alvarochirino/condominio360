import { BadRequestException, Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ChargeType, PaymentMethod, Prisma } from '@prisma/client';
import { formatBs, LABELS, RealtimeEvent, type Charge, type FinanceSummary, type LedgerMove, type Payment, type PaymentCheckout } from '@condominio360/shared';
import { laPazPeriod, nextPeriod, periodLabel } from '../../common/time';
import { AuditService, type AuditActor } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { extraordinaryPeriod, inMora, periodTotals, prorate, TOLERANCE_CENTS } from './ledger';
import { PAYMENT_PROVIDER, type CheckoutMethod, type PaymentProvider } from './payment-provider';

type Tx = Prisma.TransactionClient;

/**
 * Cobros iniciados en la pasarela con QR, tarjeta o billetera: sólo los confirma la pasarela (webhook o
 * consulta de estado). No entran en la conciliación manual aunque estén pendientes; un QR abandonado no se
 * puede dar por cobrado. Las transferencias sí se concilian contra el extracto.
 */
const PASARELA_EN_CURSO = { provider: { not: null }, method: { in: ['QR', 'CARD', 'EWALLET'] } } satisfies Prisma.PaymentWhereInput;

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
    concept: p.concept,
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
    @Inject(PAYMENT_PROVIDER) private readonly provider: PaymentProvider,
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
  async emitMonthly(condominiumId: string, period: string, actor: AuditActor | null, budgetCents?: number) {
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) throw new BadRequestException('Periodo inválido, usar AAAA-MM');
    let condo = await this.prisma.condominium.findUniqueOrThrow({ where: { id: condominiumId } });
    if (budgetCents !== undefined && budgetCents !== condo.monthlyBudgetCents) {
      if (!Number.isInteger(budgetCents) || budgetCents <= 0) throw new BadRequestException('El presupuesto debe ser mayor a cero');
      condo = await this.prisma.condominium.update({ where: { id: condominiumId }, data: { monthlyBudgetCents: budgetCents } });
      await this.audit.log(actor ?? { condominiumId }, 'BUDGET_UPDATED', 'Condominium', condominiumId, { budgetCents });
    }
    if (condo.monthlyBudgetCents <= 0) {
      throw new BadRequestException('Configurá el presupuesto mensual antes de emitir expensas');
    }
    const units = await this.prisma.unit.findMany({ where: { condominiumId } });
    const dueDate = dueDateFor(period, condo.dueDay);
    let created = 0;
    let skipped = 0;
    // Prorrateo exacto: la suma de las expensas es igual al presupuesto (sin centavos de más o de menos).
    const shares = new Map(
      prorate(condo.monthlyBudgetCents, units.map((u) => ({ id: u.id, coefficient: Number(u.coefficient) }))).map((s) => [s.unitId, s.amountCents]),
    );
    for (const u of units) {
      const amount = Number(u.coefficient) > 0 ? (shares.get(u.id) ?? 0) : 0;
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
            description: `Expensa ordinaria ${periodLabel(period)}`,
            amountCents: amount,
            dueDate,
          },
        });
        created++;
        await this.applyCredit(u.id);
        await this.notifications.toUnit(u.id, {
          category: 'pagos',
          condominiumId,
          title: 'Nueva expensa emitida',
          body: `Expensa ${periodLabel(period)}: ${formatBs(amount)}. Vence el ${dueDate.toISOString().slice(0, 10)}.`,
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
      category: 'pagos',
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
      category: 'pagos',
      condominiumId: p.condominiumId,
      title: 'Pago observado',
      body: `Tu pago de ${formatBs(p.amountCents)} fue observado: ${reason}`,
      data: { screen: 'payments' },
    });
    return toPayment(updated, process.env.PUBLIC_URL ?? '');
  }

  // ---------------- Período activo, mora y agregados (V.finanzas / V.comunidad) ----------------

  /** Período activo = último período de expensas emitido; si no hay ninguno, el mes en curso (La Paz). */
  async activePeriod(condominiumId: string) {
    const last = await this.prisma.charge.findFirst({
      where: { condominiumId, type: 'EXPENSA', period: { not: null } },
      orderBy: { period: 'desc' },
      select: { period: true },
    });
    return last?.period && /^\d{4}-\d{2}$/.test(last.period) ? last.period : laPazPeriod();
  }

  /** Cargos vigentes que pueden pertenecer al período (los filtra `periodTotals`). */
  private periodCandidates(condominiumId: string, period: string) {
    const from = new Date(`${period}-01T00:00:00-04:00`);
    return this.prisma.charge.findMany({
      where: {
        condominiumId,
        status: { not: 'VOID' },
        OR: [
          { type: 'EXPENSA', period },
          { type: 'EXTRAORDINARIA', period: { startsWith: `${period}-X` } },
          { type: { notIn: ['EXPENSA', 'EXTRAORDINARIA'] }, createdAt: { gte: from } },
        ],
      },
      select: { unitId: true, type: true, period: true, amountCents: true, paidCents: true, createdAt: true },
    });
  }

  /** Unidades en mora: deben períodos anteriores al activo (`inMora` del prototipo). */
  async moraUnits(condominiumId: string) {
    const period = await this.activePeriod(condominiumId);
    const [bal, charges] = await Promise.all([this.balances(condominiumId), this.periodCandidates(condominiumId, period)]);
    const { perUnit } = periodTotals(charges, period);
    const set = new Set<string>();
    for (const [unitId, b] of bal) if (inMora(b, perUnit.get(unitId) ?? 0)) set.add(unitId);
    return set;
  }

  async summary(condominiumId: string): Promise<FinanceSummary> {
    const period = await this.activePeriod(condominiumId);
    const [condo, units, bal, charges, pendingPayments, lastCharges, lastPayments] = await Promise.all([
      this.prisma.condominium.findUniqueOrThrow({ where: { id: condominiumId } }),
      this.prisma.unit.count({ where: { condominiumId } }),
      this.balances(condominiumId),
      this.periodCandidates(condominiumId, period),
      this.prisma.payment.count({ where: { condominiumId, status: 'PENDING', NOT: PASARELA_EN_CURSO } }),
      this.prisma.charge.findMany({
        where: { condominiumId, status: { not: 'VOID' } },
        include: chargeInclude,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 14,
      }),
      this.prisma.payment.findMany({
        where: { condominiumId, status: { not: 'REJECTED' } },
        include: paymentInclude,
        orderBy: [{ paidAt: 'desc' }, { id: 'desc' }],
        take: 14,
      }),
    ]);
    const t = periodTotals(charges, period);
    let receivable = 0;
    let withBalance = 0;
    let mora = 0;
    let moraDebt = 0;
    for (const [unitId, b] of bal) {
      if (b > 0) receivable += b;
      if (b > TOLERANCE_CENTS) withBalance++;
      const cur = t.perUnit.get(unitId) ?? 0;
      if (inMora(b, cur)) {
        mora++;
        moraDebt += b - cur;
      }
    }
    const movements: LedgerMove[] = [
      ...lastCharges.map((c) => ({
        id: c.id,
        kind: 'charge' as const,
        date: c.createdAt.toISOString(),
        unitCode: c.unit.code,
        description: c.description,
        method: null,
        amountCents: c.amountCents,
        paymentStatus: null,
      })),
      ...lastPayments.map((p) => ({
        id: p.id,
        kind: 'payment' as const,
        date: p.paidAt.toISOString(),
        unitCode: p.unit.code,
        description: p.reference ?? 'Pago registrado',
        method: p.method,
        amountCents: -p.amountCents,
        paymentStatus: p.status,
      })),
    ]
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
      .slice(0, 14);
    return {
      period,
      nextPeriod: nextPeriod(period),
      budgetCents: condo.monthlyBudgetCents,
      units,
      emittedCents: t.emitted,
      collectedCents: t.collected,
      receivableCents: receivable,
      unitsWithBalance: withBalance,
      unitsInMora: mora,
      moraDebtCents: moraDebt,
      pendingPayments,
      byConcept: t.byConcept,
      movements,
    };
  }

  /** Cuota extraordinaria: prorratea el total entre todas las unidades por coeficiente (`fExtra`). */
  async extraordinary(ctx: RequestContext, concept: string, totalCents: number) {
    const units = await this.prisma.unit.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: { code: 'asc' } });
    if (units.length === 0) throw new BadRequestException('El condominio no tiene unidades');
    const period = await this.activePeriod(ctx.condominiumId);
    const batches = await this.prisma.charge.findMany({
      where: { condominiumId: ctx.condominiumId, type: 'EXTRAORDINARIA', period: { startsWith: `${period}-X` } },
      distinct: ['period'],
      select: { period: true },
    });
    const code = extraordinaryPeriod(period, batches.length + 1);
    const shares = prorate(
      totalCents,
      units.map((u) => ({ id: u.id, coefficient: Number(u.coefficient) })),
    );
    const condo = await this.prisma.condominium.findUniqueOrThrow({ where: { id: ctx.condominiumId } });
    const dueDate = dueDateFor(nextPeriod(laPazPeriod()), condo.dueDay);
    const description = `Cuota extraordinaria · ${concept}`;
    await this.prisma.charge.createMany({
      data: shares
        .filter((s) => s.amountCents > 0)
        .map((s) => ({
          condominiumId: ctx.condominiumId,
          unitId: s.unitId,
          type: 'EXTRAORDINARIA' as const,
          period: code,
          description,
          amountCents: s.amountCents,
          dueDate,
        })),
    });
    for (const s of shares) {
      if (s.amountCents <= 0) continue;
      await this.applyCredit(s.unitId);
      await this.notifications.toUnit(s.unitId, {
        category: 'pagos',
        condominiumId: ctx.condominiumId,
        title: 'Cuota extraordinaria',
        body: `${concept}: ${formatBs(s.amountCents)}. Vence el ${dueDate.toISOString().slice(0, 10)}.`,
        data: { screen: 'payments' },
      });
    }
    const created = shares.filter((s) => s.amountCents > 0).length;
    await this.audit.log(ctx, 'EXTRAORDINARY_CHARGED', 'Condominium', ctx.condominiumId, { concept, totalCents, period: code, created });
    return { created, totalCents };
  }

  /** Concilia los pagos pendientes indicados contra el extracto: los confirma uno por uno. */
  async reconcile(ctx: RequestContext, ids: string[]) {
    const pending = await this.prisma.payment.findMany({
      where: { id: { in: ids }, condominiumId: ctx.condominiumId, status: 'PENDING', NOT: PASARELA_EN_CURSO },
      select: { id: true },
    });
    for (const p of pending) await this.confirmPayment(ctx, p.id);
    await this.audit.log(ctx, 'PAYMENTS_RECONCILED', 'Condominium', ctx.condominiumId, { count: pending.length });
    return { reconciled: pending.length };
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

  /**
   * Hoja de pago de la app (`paySheet`): inicia el cobro en la pasarela y deja el pago PENDING con su
   * referencia. Se confirma por webhook o con `checkCheckout` («Ya pagué»).
   */
  async checkout(ctx: RequestContext, dto: { unitId?: string; amountCents: number; method: CheckoutMethod; concept: string }): Promise<PaymentCheckout> {
    const unitId = ctx.resolveUnit(dto.unitId);
    const unit = await this.prisma.unit.findFirst({ where: { id: unitId, condominiumId: ctx.condominiumId }, include: { condominium: { select: { name: true } } } });
    if (!unit) throw new NotFoundException('Unidad no encontrada');
    const period = laPazPeriod(new Date());
    const MON = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
    const periodTag = `${MON[Number(period.slice(5, 7)) - 1]}${period.slice(2, 4)}`;
    const r = await this.provider.createCheckout({
      amountCents: dto.amountCents,
      method: dto.method,
      concept: dto.concept,
      unitCode: unit.code,
      condominiumName: unit.condominium.name,
      periodTag,
    });
    const payment = await this.prisma.payment.create({
      data: {
        condominiumId: ctx.condominiumId,
        unitId,
        amountCents: dto.amountCents,
        method: dto.method,
        reference: r.reference,
        provider: this.provider.name,
        concept: dto.concept,
        checkoutExpiresAt: r.expiresAt,
        createdById: ctx.userId,
      },
      include: paymentInclude,
    });
    await this.audit.log(ctx, 'PAYMENT_CHECKOUT', 'Payment', payment.id, { amountCents: dto.amountCents, method: dto.method, concept: dto.concept });
    return {
      payment: toPayment(payment, process.env.PUBLIC_URL ?? ''),
      provider: this.provider.name,
      simulated: this.provider.simulated,
      expiresAt: r.expiresAt?.toISOString() ?? null,
      qrPayload: r.qrPayload,
      redirectUrl: r.redirectUrl,
      bank: r.bank,
    };
  }

  /** «Ya pagué»: consulta el estado en la pasarela y confirma el pago si fue aprobado. */
  async checkCheckout(ctx: RequestContext, paymentId: string): Promise<Payment> {
    const p = await this.prisma.payment.findFirst({ where: { id: paymentId, condominiumId: ctx.condominiumId }, include: paymentInclude });
    if (!p) throw new NotFoundException('Pago no encontrado');
    ctx.assertUnitAccess(p.unitId);
    if (p.status !== 'PENDING' || !p.provider) return toPayment(p, process.env.PUBLIC_URL ?? '');
    if (p.checkoutExpiresAt && p.checkoutExpiresAt.getTime() < Date.now()) {
      throw new BadRequestException('El QR venció. Generá uno nuevo.');
    }
    const st = await this.provider.status({ reference: p.reference, method: p.method, amountCents: p.amountCents });
    if (st === 'PAID') return this.confirmPayment({ condominiumId: p.condominiumId }, p.id);
    if (st === 'FAILED') {
      const r = await this.prisma.payment.update({ where: { id: p.id }, data: { status: 'REJECTED', rejectionReason: 'Rechazado por la pasarela' }, include: paymentInclude });
      return toPayment(r, process.env.PUBLIC_URL ?? '');
    }
    return toPayment(p, process.env.PUBLIC_URL ?? '');
  }

  /** Webhook de la pasarela: confirma el pago QR cuya referencia coincide. */
  async handleWebhook(provider: string, body: { reference?: string; amountCents?: number; providerTxId?: string; status?: string }) {
    if (body.status !== 'PAID' || !body.reference) return { ok: true, ignored: true };
    const p = await this.prisma.payment.findFirst({
      where: { reference: body.reference, status: 'PENDING', OR: [{ method: 'QR' }, { provider: { not: null } }] },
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
          category: 'pagos',
          condominiumId: c.id,
          title: 'Recargo por mora',
          body: `Se aplicó un recargo de ${formatBs(fee)} por ${ch.description}.`,
          data: { screen: 'payments' },
        });
      }
    }
  }
}
