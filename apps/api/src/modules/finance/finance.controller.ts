import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  RawBodyRequest,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ChargeStatus, ChargeType, PaymentMethod, PaymentStatus } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { createHmac, timingSafeEqual } from 'crypto';
import type { Request } from 'express';
import type { RequestContext } from '../../common/context';
import { Ctx, Public, Roles, RequireModule } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { FinanceService, toCharge, toPayment } from './finance.service';

class CreateChargeDto {
  @IsString() unitId: string;
  @IsEnum(ChargeType) type: ChargeType;
  @IsString() @MaxLength(200) description: string;
  @IsInt() @Min(1) amountCents: number;
  @IsDateString() dueDate: string;
}

class EmitDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/) period: string;
  /** Presupuesto mensual en centavos; si cambia, se actualiza el del condominio antes de emitir. */
  @IsOptional() @IsInt() @Min(1) budgetCents?: number;
}

class ExtraordinaryDto {
  @IsString() @MinLength(3) @MaxLength(120) concept: string;
  @IsInt() @Min(1) totalCents: number;
}

class ReconcileDto {
  @IsArray() @ArrayMaxSize(500) @IsString({ each: true }) ids: string[];
}

class CheckoutDto {
  @IsOptional() @IsString() unitId?: string;
  @IsInt() @Min(1) amountCents: number;
  @IsIn(['QR', 'CARD', 'TRANSFER', 'EWALLET']) method: 'QR' | 'CARD' | 'TRANSFER' | 'EWALLET';
  @IsString() @MinLength(2) @MaxLength(120) concept: string;
}

class CreatePaymentDto {
  @IsOptional() @IsString() unitId?: string;
  @IsInt() @Min(1) amountCents: number;
  @IsEnum(PaymentMethod) method: PaymentMethod;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
  @IsOptional() @IsString() receiptFileId?: string;
}

class RejectDto {
  @IsString() @MinLength(3) reason: string;
}

@ApiTags('finance')
@ApiBearerAuth()
@RequireModule('PAY')
@Controller('finance')
export class FinanceController {
  constructor(
    private readonly finance: FinanceService,
    private readonly prisma: PrismaService,
    private readonly cfg: ConfigService,
  ) {}

  @Get('charges')
  async charges(
    @Ctx() ctx: RequestContext,
    @Query('unitId') unitId?: string,
    @Query('status') status?: ChargeStatus,
    @Query('period') period?: string,
  ) {
    if (unitId) ctx.assertUnitAccess(unitId);
    const rows = await this.prisma.charge.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(unitId ? { unitId } : ctx.isFinance ? {} : { unitId: { in: ctx.unitIds } }),
        ...(status ? { status } : {}),
        ...(period ? { period } : {}),
      },
      include: this.finance.chargeInclude,
      orderBy: [{ dueDate: 'desc' }, { unit: { code: 'asc' } }],
      take: 500,
    });
    return rows.map(toCharge);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Post('charges')
  async createCharge(@Ctx() ctx: RequestContext, @Body() dto: CreateChargeDto) {
    ctx.assertUnitAccess(dto.unitId);
    const unit = await this.prisma.unit.findFirstOrThrow({ where: { id: dto.unitId, condominiumId: ctx.condominiumId } });
    return this.finance.createCharge(
      ctx.condominiumId,
      { unitId: unit.id, type: dto.type, description: dto.description, amountCents: dto.amountCents, dueDate: new Date(dto.dueDate) },
      ctx,
    );
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Post('charges/emit-monthly')
  @HttpCode(200)
  emit(@Ctx() ctx: RequestContext, @Body() dto: EmitDto) {
    return this.finance.emitMonthly(ctx.condominiumId, dto.period, ctx, dto.budgetCents);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Post('charges/extraordinary')
  extraordinary(@Ctx() ctx: RequestContext, @Body() dto: ExtraordinaryDto) {
    return this.finance.extraordinary(ctx, dto.concept.trim(), dto.totalCents);
  }

  /** Agregados del período activo: KPI, cargos por concepto y últimos movimientos. */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Get('summary')
  summary(@Ctx() ctx: RequestContext) {
    return this.finance.summary(ctx.condominiumId);
  }

  @Get('statement/:unitId')
  statement(@Ctx() ctx: RequestContext, @Param('unitId') unitId: string) {
    return this.finance.statement(ctx, unitId);
  }

  @Get('payments')
  async payments(@Ctx() ctx: RequestContext, @Query('status') status?: PaymentStatus, @Query('unitId') unitId?: string) {
    if (unitId) ctx.assertUnitAccess(unitId);
    const rows = await this.prisma.payment.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(unitId ? { unitId } : ctx.isFinance ? {} : { unitId: { in: ctx.unitIds } }),
        ...(status ? { status } : {}),
      },
      include: this.finance.paymentInclude,
      orderBy: { paidAt: 'desc' },
      take: 300,
    });
    return rows.map((p) => toPayment(p, this.cfg.get<string>('publicUrl') ?? ''));
  }

  @Post('payments')
  createPayment(@Ctx() ctx: RequestContext, @Body() dto: CreatePaymentDto) {
    return this.finance.createPayment(ctx, dto);
  }

  /** Hoja de pago de la app: inicia el cobro en la pasarela (QR, tarjeta, transferencia o billetera). */
  @Post('payments/checkout')
  checkout(@Ctx() ctx: RequestContext, @Body() dto: CheckoutDto) {
    return this.finance.checkout(ctx, dto);
  }

  /** «Ya pagué»: consulta la pasarela y confirma el pago si quedó aprobado. */
  @Post('payments/:id/check')
  @HttpCode(200)
  check(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.finance.checkCheckout(ctx, id);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Post('payments/reconcile')
  @HttpCode(200)
  reconcile(@Ctx() ctx: RequestContext, @Body() dto: ReconcileDto) {
    return this.finance.reconcile(ctx, dto.ids);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Post('payments/:id/confirm')
  @HttpCode(200)
  confirm(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.finance.confirmPayment(ctx, id);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Post('payments/:id/reject')
  @HttpCode(200)
  reject(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: RejectDto) {
    return this.finance.rejectPayment(ctx, id, dto.reason);
  }

  /**
   * Webhook de la pasarela de pagos QR. Firma: cabecera X-Signature = HMAC-SHA256(cuerpo, PAYMENT_WEBHOOK_SECRET) en hex.
   */
  @Public()
  @Post('webhooks/:provider')
  @HttpCode(200)
  webhook(
    @Param('provider') provider: string,
    @Headers('x-signature') signature: string | undefined,
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, unknown>,
  ) {
    const secret = this.cfg.get<string>('paymentWebhookSecret') ?? '';
    const expected = createHmac('sha256', secret).update(req.rawBody ?? Buffer.from('')).digest('hex');
    const a = Buffer.from(signature ?? '');
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException('Firma inválida');
    return this.finance.handleWebhook(provider, body as never);
  }
}
