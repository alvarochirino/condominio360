import { BadRequestException, Body, Controller, Get, HttpCode, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AccessDirection, AccessPassKind, AccessPassStatus, Prisma } from '@prisma/client';
import { IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, IsIn } from 'class-validator';
import { randomBytes } from 'crypto';
import { RealtimeEvent, type AccessPass, type AccessValidation, type AccessVisit } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles, RequireModule } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

const include = { unit: { select: { code: true } } } satisfies Prisma.AccessPassInclude;
function toPass(p: Prisma.AccessPassGetPayload<{ include: typeof include }>): AccessPass {
  return {
    id: p.id,
    code: p.code,
    unitId: p.unitId,
    unitCode: p.unit.code,
    kind: p.kind,
    visitorName: p.visitorName,
    visitorDocument: p.visitorDocument,
    vehiclePlate: p.vehiclePlate,
    deliveryMode: p.deliveryMode,
    validFrom: p.validFrom.toISOString(),
    validUntil: p.validUntil.toISOString(),
    maxUses: p.maxUses,
    uses: p.uses,
    status: p.status,
  };
}

/** Código legible para QR, sin caracteres ambiguos. */
export function newCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = randomBytes(10);
  return 'C360-' + Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
}

class CreatePassDto {
  @IsOptional() @IsString() unitId?: string;
  @IsOptional() @IsEnum(AccessPassKind) kind?: AccessPassKind;
  @IsString() @MinLength(2) @MaxLength(80) visitorName: string;
  @IsOptional() @IsString() @MaxLength(30) visitorDocument?: string;
  @IsOptional() @IsString() @MaxLength(15) vehiclePlate?: string;
  @IsDateString() validFrom: string;
  @IsDateString() validUntil: string;
  @IsOptional() @IsInt() @Min(1) @Max(20) maxUses?: number;
  @IsOptional() @IsIn(['porteria', 'puerta']) deliveryMode?: string;
}

class ValidateDto {
  @IsString() code: string;
  @IsOptional() @IsEnum(AccessDirection) direction?: AccessDirection;
}

@ApiTags('access')
@ApiBearerAuth()
@RequireModule('ACCESS')
@Controller('access')
export class AccessController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Get('passes')
  async passes(@Ctx() ctx: RequestContext, @Query('mine') mine?: string, @Query('status') status?: AccessPassStatus) {
    const onlyMine = mine === 'true' || !(ctx.isStaff || ctx.isGuard);
    const rows = await this.prisma.accessPass.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(onlyMine ? { unitId: { in: ctx.unitIds } } : {}),
        ...(status ? { status } : {}),
      },
      include,
      orderBy: { validFrom: 'desc' },
      take: 200,
    });
    return rows.map(toPass);
  }

  @Post('passes')
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreatePassDto) {
    const unitId = ctx.resolveUnit(dto.unitId);
    const unit = await this.prisma.unit.findFirst({ where: { id: unitId, condominiumId: ctx.condominiumId } });
    if (!unit) throw new NotFoundException('Unidad no encontrada');
    const validFrom = new Date(dto.validFrom);
    const validUntil = new Date(dto.validUntil);
    if (validUntil <= validFrom) throw new BadRequestException('La vigencia es inválida');
    if (validUntil.getTime() - validFrom.getTime() > 31 * 86_400_000) {
      throw new BadRequestException('La vigencia máxima de un pase es de 31 días');
    }
    const p = await this.prisma.accessPass.create({
      data: {
        condominiumId: ctx.condominiumId,
        unitId,
        createdById: ctx.userId,
        code: newCode(),
        kind: dto.kind ?? 'VISIT',
        visitorName: dto.visitorName,
        visitorDocument: dto.visitorDocument,
        vehiclePlate: dto.vehiclePlate?.toUpperCase(),
        deliveryMode: dto.kind === 'DELIVERY' ? (dto.deliveryMode ?? 'porteria') : null,
        validFrom,
        validUntil,
        maxUses: dto.maxUses ?? 1,
      },
      include,
    });
    await this.audit.log(ctx, 'PASS_CREATED', 'AccessPass', p.id, { visitor: dto.visitorName });
    return toPass(p);
  }

  @Post('passes/:id/revoke')
  async revoke(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const p = await this.prisma.accessPass.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!p) throw new NotFoundException();
    ctx.assertUnitAccess(p.unitId);
    const updated = await this.prisma.accessPass.update({ where: { id }, data: { status: 'REVOKED' }, include });
    await this.audit.log(ctx, 'PASS_REVOKED', 'AccessPass', id);
    return toPass(updated);
  }

  /** Validación en portería (lectura del QR por el guardia). */
  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  @Post('validate')
  @HttpCode(200)
  async validate(@Ctx() ctx: RequestContext, @Body() dto: ValidateDto): Promise<AccessValidation> {
    const direction = dto.direction ?? 'IN';
    const p = await this.prisma.accessPass.findFirst({
      where: { code: dto.code.trim().toUpperCase(), condominiumId: ctx.condominiumId },
      include,
    });
    if (!p) return { valid: false, message: 'Código no reconocido en este condominio' };
    const now = new Date();
    // La salida de alguien que ingresó se registra siempre, aunque el pase ya haya vencido o se haya usado.
    if (direction === 'OUT') {
      const lastLog = await this.prisma.accessLog.findFirst({ where: { accessPassId: p.id }, orderBy: { createdAt: 'desc' } });
      if (lastLog?.direction !== 'IN') return { valid: false, message: 'No hay un ingreso registrado con este pase', pass: toPass(p) };
      return this.register(ctx, p, 'OUT', p.uses);
    }
    if (p.status === 'REVOKED') return { valid: false, message: 'Pase anulado por el residente', pass: toPass(p) };
    if (now < p.validFrom) return { valid: false, message: 'El pase todavía no está vigente', pass: toPass(p) };
    if (now > p.validUntil || p.status === 'EXPIRED') {
      if (p.status === 'ACTIVE') await this.prisma.accessPass.update({ where: { id: p.id }, data: { status: 'EXPIRED' } });
      return { valid: false, message: 'Pase vencido', pass: toPass(p) };
    }
    if (p.status === 'USED' || p.uses >= p.maxUses) {
      return { valid: false, message: 'El pase ya fue utilizado', pass: toPass(p) };
    }
    return this.register(ctx, p, 'IN', p.uses + 1);
  }

  private async register(
    ctx: RequestContext,
    p: Prisma.AccessPassGetPayload<{ include: typeof include }>,
    direction: AccessDirection,
    uses: number,
  ): Promise<AccessValidation> {
    const [updated] = await this.prisma.$transaction([
      this.prisma.accessPass.update({
        where: { id: p.id },
        data: { uses, status: uses >= p.maxUses && direction === 'IN' ? 'USED' : p.status },
        include,
      }),
      this.prisma.accessLog.create({
        data: {
          condominiumId: ctx.condominiumId,
          accessPassId: p.id,
          direction,
          visitorName: p.visitorName,
          vehiclePlate: p.vehiclePlate,
          guardId: ctx.userId,
        },
      }),
    ]);
    const result: AccessValidation = {
      valid: true,
      message: direction === 'IN' ? `Ingreso autorizado a la unidad ${p.unit.code}` : 'Salida registrada',
      pass: toPass(updated),
    };
    this.realtime.toCondominium(ctx.condominiumId, RealtimeEvent.ACCESS_VALIDATED, result);
    if (direction === 'IN') {
      await this.notifications.toUnit(p.unitId, {
        category: 'seguridad',
        condominiumId: ctx.condominiumId,
        title: 'Tu visita llegó',
        body: `${p.visitorName} ingresó al condominio.`,
        data: { screen: 'visits' },
      });
    }
    return result;
  }

  /**
   * Registro de visitas (prototipo `V.accesos`): pases vigentes y los que tuvieron movimiento en las últimas 24 h,
   * con su estado según la bitácora: autorizada (sin ingreso), dentro (último movimiento = ingreso) o salió.
   */
  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  @Get('visits')
  async visits(@Ctx() ctx: RequestContext): Promise<AccessVisit[]> {
    const now = new Date();
    const since = new Date(now.getTime() - 86_400_000);
    const rows = await this.prisma.accessPass.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        OR: [{ status: 'ACTIVE', validUntil: { gt: now } }, { logs: { some: { createdAt: { gte: since } } } }],
      },
      include: { ...include, logs: { orderBy: { createdAt: 'desc' }, take: 1 } },
      // Como el prototipo: el último QR emitido arriba.
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(({ logs, ...p }) => {
      const last = logs[0];
      return {
        ...toPass(p),
        state: !last ? 'autorizada' : last.direction === 'IN' ? 'dentro' : 'salio',
        since: (last?.createdAt ?? p.validFrom).toISOString(),
      };
    });
  }

  /** Bitácora de portería. date = AAAA-MM-DD (hora de Bolivia). */
  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  @Get('logs')
  async logs(@Ctx() ctx: RequestContext, @Query('date') date?: string) {
    const day = date ?? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date());
    const from = new Date(`${day}T00:00:00-04:00`);
    const to = new Date(from.getTime() + 86_400_000);
    const rows = await this.prisma.accessLog.findMany({
      where: { condominiumId: ctx.condominiumId, createdAt: { gte: from, lt: to } },
      include: { accessPass: { include: { unit: { select: { code: true } } } }, guard: { select: { fullName: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((l) => ({
      id: l.id,
      direction: l.direction,
      visitorName: l.visitorName,
      unitCode: l.accessPass?.unit.code ?? null,
      vehiclePlate: l.vehiclePlate,
      guardName: l.guard?.fullName ?? null,
      createdAt: l.createdAt.toISOString(),
    }));
  }
}

@Module({ controllers: [AccessController] })
export class AccessModule {}
