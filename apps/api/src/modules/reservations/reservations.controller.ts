import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { LABELS, type Reservation } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles, RequireModule } from '../../common/decorators';
import { newCode } from '../access/access.controller';
import { PrismaService } from '../../prisma/prisma.service';
import { FinanceModule } from '../finance/finance.module';
import { FinanceService } from '../finance/finance.service';
import { NotificationsService } from '../notifications/notifications.service';

const include = { commonArea: { select: { name: true } }, unit: { select: { code: true } } } satisfies Prisma.ReservationInclude;
function toReservation(r: Prisma.ReservationGetPayload<{ include: typeof include }>): Reservation {
  return {
    id: r.id,
    commonAreaId: r.commonAreaId,
    commonAreaName: r.commonArea.name,
    unitId: r.unitId,
    unitCode: r.unit.code,
    startsAt: r.startsAt.toISOString(),
    endsAt: r.endsAt.toISOString(),
    status: r.status,
    notes: r.notes,
    motive: r.motive,
    guests: r.guests,
    honoree: r.honoree,
    passCode: r.passCode,
  };
}

/** Turno "HH:MM–HH:MM" (raya corta, como en el prototipo). */
const SLOT = /^\d{2}:\d{2}–\d{2}:\d{2}$/;
/** Fotos por área: la primera es la portada en la app (`SpacePic`); el resto, la tira de miniaturas. */
export const MAX_PHOTOS = 8;

class CreateAreaDto {
  @IsString() @MaxLength(80) name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsInt() @Min(1) capacity?: number;
  @IsOptional() @IsInt() @Min(0) priceCents?: number;
  @IsOptional() @IsBoolean() requiresApproval?: boolean;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) openTime?: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) closeTime?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_PHOTOS) @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] }, { each: true }) photos?: string[];
  @IsOptional() @IsString() @MaxLength(500) rules?: string;
  @IsOptional() @IsInt() @Min(0) depositCents?: number;
  @IsOptional() @IsArray() @Matches(SLOT, { each: true }) slots?: string[];
  @IsOptional() @IsInt() @Min(1) maxPerSlot?: number;
}
/** Edición parcial: todos los campos opcionales. */
export class UpdateAreaDto {
  @IsOptional() @IsString() @MaxLength(80) name?: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsInt() @Min(1) capacity?: number;
  @IsOptional() @IsInt() @Min(0) priceCents?: number;
  @IsOptional() @IsBoolean() requiresApproval?: boolean;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) openTime?: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) closeTime?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_PHOTOS) @IsUrl({ require_tld: false, require_protocol: true, protocols: ['http', 'https'] }, { each: true }) photos?: string[];
  @IsOptional() @IsString() @MaxLength(500) rules?: string;
  @IsOptional() @IsInt() @Min(0) depositCents?: number;
  @IsOptional() @IsArray() @Matches(SLOT, { each: true }) slots?: string[];
  @IsOptional() @IsInt() @Min(1) maxPerSlot?: number;
}

class CreateReservationDto {
  @IsString() commonAreaId: string;
  @IsOptional() @IsString() unitId?: string;
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsIn(['Cumpleaños', 'Churrasqueada', 'Reunión familiar', 'Otro']) motive?: string;
  @IsOptional() @IsInt() @Min(1) guests?: number;
  @IsOptional() @IsString() @MaxLength(80) honoree?: string;
}

class StatusDto {
  @IsIn(['APPROVED', 'REJECTED']) status: 'APPROVED' | 'REJECTED';
}

/** Hora local HH:MM de una fecha en la zona del condominio. */
function localHHMM(d: Date, tz: string) {
  return new Intl.DateTimeFormat('es-BO', { timeZone: tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
}

@ApiTags('reservations')
@ApiBearerAuth()
@RequireModule('COMMUNITY')
@Controller()
export class ReservationsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly finance: FinanceService,
  ) {}

  @Get('common-areas')
  areas(@Ctx() ctx: RequestContext) {
    return this.prisma.commonArea.findMany({
      where: { condominiumId: ctx.condominiumId, ...(ctx.isStaff ? {} : { active: true }) },
      orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
    });
  }

  /**
   * Turnos ocupados de un área en un mes ("YYYY-MM"), pa’l calendario de la app: libre, un turno libre o lleno.
   * Sólo devuelve fecha y turno (sin datos de otras unidades).
   */
  @Get('common-areas/:id/booked')
  async booked(@Ctx() ctx: RequestContext, @Param('id') id: string, @Query('month') month: string) {
    if (!/^\d{4}-\d{2}$/.test(month ?? '')) throw new BadRequestException('Mes inválido (YYYY-MM)');
    const area = await this.prisma.commonArea.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!area) throw new NotFoundException();
    const condo = await this.prisma.condominium.findUniqueOrThrow({ where: { id: ctx.condominiumId } });
    const [y, m] = month.split('-').map(Number);
    const from = new Date(Date.UTC(y, m - 1, 1) - 86_400_000);
    const to = new Date(Date.UTC(y, m, 1) + 86_400_000);
    const rows = await this.prisma.reservation.findMany({
      where: { commonAreaId: id, status: { in: ['PENDING', 'APPROVED'] }, startsAt: { gte: from, lt: to } },
      select: { startsAt: true, endsAt: true },
    });
    const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: condo.timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    return rows
      .map((r) => ({ date: day(r.startsAt), slot: `${localHHMM(r.startsAt, condo.timezone)}–${localHHMM(r.endsAt, condo.timezone)}` }))
      .filter((r) => r.date.startsWith(month));
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post('common-areas')
  async createArea(@Ctx() ctx: RequestContext, @Body() dto: CreateAreaDto) {
    const a = await this.prisma.commonArea.create({ data: { ...dto, photos: dto.photos ?? [], condominiumId: ctx.condominiumId } });
    await this.audit.log(ctx, 'AREA_CREATED', 'CommonArea', a.id);
    return a;
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('common-areas/:id')
  async updateArea(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: UpdateAreaDto) {
    const r = await this.prisma.commonArea.updateMany({ where: { id, condominiumId: ctx.condominiumId }, data: dto });
    if (!r.count) throw new NotFoundException();
    await this.audit.log(ctx, 'AREA_UPDATED', 'CommonArea', id, { ...dto });
    return this.prisma.commonArea.findUnique({ where: { id } });
  }

  @Get('reservations')
  async list(
    @Ctx() ctx: RequestContext,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('mine') mine?: string,
    @Query('commonAreaId') commonAreaId?: string,
  ) {
    const onlyMine = mine === 'true' || !ctx.isStaff;
    const rows = await this.prisma.reservation.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(onlyMine && !commonAreaId ? { unitId: { in: ctx.unitIds } } : {}),
        ...(commonAreaId ? { commonAreaId, status: { in: ['PENDING', 'APPROVED'] } } : {}),
        ...(from || to ? { startsAt: { ...(from ? { gte: new Date(from) } : {}), ...(to ? { lte: new Date(to) } : {}) } } : {}),
      },
      include,
      orderBy: { startsAt: 'asc' },
      take: 300,
    });
    // Un residente que consulta la ocupación de un área ve horarios, no a otras unidades.
    return rows.map((r) => {
      const dto = toReservation(r);
      if (!ctx.isStaff && !ctx.unitIds.includes(r.unitId)) return { ...dto, unitId: '', unitCode: undefined, notes: null };
      return dto;
    });
  }

  @Post('reservations')
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateReservationDto) {
    const unitId = ctx.resolveUnit(dto.unitId);
    // La administración reserva a nombre de cualquier unidad, pero sólo de su condominio.
    const unit = await this.prisma.unit.findFirst({ where: { id: unitId, condominiumId: ctx.condominiumId } });
    if (!unit) throw new NotFoundException('Unidad no encontrada');
    const area = await this.prisma.commonArea.findFirst({ where: { id: dto.commonAreaId, condominiumId: ctx.condominiumId, active: true } });
    if (!area) throw new NotFoundException('Área no disponible');
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) throw new BadRequestException('La hora de fin debe ser posterior al inicio');
    if (startsAt < new Date()) throw new BadRequestException('No se puede reservar en el pasado');
    if (dto.guests && area.capacity && dto.guests > area.capacity) throw new BadRequestException(`Poné entre 1 y ${area.capacity} invitados.`);
    const condo = await this.prisma.condominium.findUniqueOrThrow({ where: { id: ctx.condominiumId } });
    const s = localHHMM(startsAt, condo.timezone);
    const e = localHHMM(endsAt, condo.timezone);
    if (area.slots.length > 0) {
      if (!area.slots.includes(`${s}–${e}`)) throw new BadRequestException(`Turnos de ${area.name}: ${area.slots.join(', ')}`);
    } else if (s < area.openTime || (e > area.closeTime && e !== '00:00')) {
      throw new BadRequestException(`Horario permitido: ${area.openTime} a ${area.closeTime}`);
    }
    const byStaff = ctx.isStaff;

    const reservation = await this.prisma.$transaction(
      async (tx) => {
        const overlap = await tx.reservation.count({
          where: {
            commonAreaId: area.id,
            status: { in: ['PENDING', 'APPROVED'] },
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
          },
        });
        if (overlap >= Math.max(1, area.maxPerSlot)) {
          throw new ConflictException(area.slots.length > 0 ? `${area.name} sin cupo para ese turno.` : 'El horario ya está reservado');
        }
        return tx.reservation.create({
          data: {
            condominiumId: ctx.condominiumId,
            commonAreaId: area.id,
            unitId,
            userId: ctx.userId,
            startsAt,
            endsAt,
            notes: dto.notes,
            motive: dto.motive,
            guests: dto.guests,
            honoree: dto.honoree?.trim() || null,
            // Reserva creada por la administración: queda confirmada (prototipo `fRes`).
            status: area.requiresApproval && !byStaff ? 'PENDING' : 'APPROVED',
          },
          include,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (reservation.status === 'APPROVED') await this.billReservation(reservation.id);
    // Pase pa’ los invitados (prototipo `respass`): portería lo valida como cualquier QR, sólo en el turno.
    let out = reservation;
    if (dto.guests) {
      const pass = await this.prisma.accessPass.create({
        data: {
          condominiumId: ctx.condominiumId,
          unitId,
          createdById: ctx.userId,
          code: newCode(),
          kind: 'VISIT',
          visitorName: `Invitados · ${area.name}${dto.honoree?.trim() ? ' · ' + dto.honoree.trim() : ''}`,
          validFrom: new Date(startsAt.getTime() - 30 * 60_000),
          validUntil: endsAt,
          maxUses: dto.guests,
          status: reservation.status === 'APPROVED' ? 'ACTIVE' : 'REVOKED',
        },
      });
      out = await this.prisma.reservation.update({ where: { id: reservation.id }, data: { passCode: pass.code }, include });
    }
    if (reservation.status === 'PENDING') {
      await this.notifications.toRoles(ctx.condominiumId, ['ADMINISTRADOR'], {
        title: 'Reserva por aprobar',
        body: `${area.name} – Unidad ${reservation.unit.code}`,
        data: { screen: 'reservations', reservationId: reservation.id },
      });
    }
    await this.audit.log(ctx, 'RESERVATION_CREATED', 'Reservation', reservation.id);
    return toReservation(out);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('reservations/:id/status')
  async setStatus(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: StatusDto) {
    const r = await this.prisma.reservation.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!r) throw new NotFoundException();
    if (r.status !== 'PENDING') throw new BadRequestException('La reserva ya fue procesada');
    const updated = await this.prisma.reservation.update({ where: { id }, data: { status: dto.status }, include });
    if (dto.status === 'APPROVED') await this.billReservation(id);
    if (updated.passCode) {
      await this.prisma.accessPass.updateMany({ where: { code: updated.passCode }, data: { status: dto.status === 'APPROVED' ? 'ACTIVE' : 'REVOKED' } });
    }
    await this.notifications.toUnit(r.unitId, {
      condominiumId: ctx.condominiumId,
      title: `Reserva ${LABELS.reservationStatus[dto.status].toLowerCase()}`,
      body: `${updated.commonArea.name}, ${updated.startsAt.toISOString().slice(0, 10)}`,
      data: { screen: 'reservations' },
    });
    await this.audit.log(ctx, `RESERVATION_${dto.status}`, 'Reservation', id);
    return toReservation(updated);
  }

  @Post('reservations/:id/cancel')
  async cancel(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const r = await this.prisma.reservation.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!r) throw new NotFoundException();
    ctx.assertUnitAccess(r.unitId);
    if (!['PENDING', 'APPROVED'].includes(r.status)) throw new BadRequestException('La reserva no se puede cancelar');
    const late = r.startsAt.getTime() - Date.now() < 86_400_000;
    const charge = await this.prisma.charge.findFirst({
      where: { unitId: r.unitId, type: 'RESERVA', period: `RES-${r.id}`, status: { not: 'VOID' } },
    });
    // Se anula el cargo de la reserva; lo que ya se había pagado vuelve a quedar como saldo a favor.
    const updated = await this.prisma.$transaction(async (tx) => {
      if (charge) {
        await tx.paymentAllocation.deleteMany({ where: { chargeId: charge.id } });
        await tx.charge.update({ where: { id: charge.id }, data: { status: 'VOID', paidCents: 0 } });
      }
      return tx.reservation.update({ where: { id }, data: { status: 'CANCELLED' }, include });
    });
    // Reglamento: cancelación con menos de 24 h → penalización del 50 % de la tarifa.
    let penaltyCents = 0;
    if (late && charge) {
      penaltyCents = Math.round(charge.amountCents * 0.5);
      await this.finance.createCharge(
        r.condominiumId,
        {
          unitId: r.unitId,
          type: 'RESERVA',
          period: `RES-PEN-${r.id}`,
          description: `Penalización por cancelación tardía · ${updated.commonArea.name}`,
          amountCents: penaltyCents,
          dueDate: new Date(Date.now() + 10 * 86_400_000),
        },
        ctx,
      );
    } else if (charge) {
      await this.finance.applyCredit(r.unitId);
    }
    if (updated.passCode) await this.prisma.accessPass.updateMany({ where: { code: updated.passCode }, data: { status: 'REVOKED' } });
    await this.audit.log(ctx, 'RESERVATION_CANCELLED', 'Reservation', id, { penaltyCents });
    return { ...toReservation(updated), penaltyCents };
  }

  /** Si el área tiene precio, la reserva aprobada se carga a la cuenta de la unidad. */
  private async billReservation(reservationId: string) {
    const r = await this.prisma.reservation.findUniqueOrThrow({ where: { id: reservationId }, include: { commonArea: true } });
    if (r.commonArea.priceCents <= 0) return;
    await this.finance.createCharge(
      r.condominiumId,
      {
        unitId: r.unitId,
        type: 'RESERVA',
        period: `RES-${r.id}`,
        description: `Reserva ${r.commonArea.name} ${r.startsAt.toISOString().slice(0, 10)}`,
        amountCents: r.commonArea.priceCents,
        dueDate: r.startsAt,
      },
      { condominiumId: r.condominiumId, userId: r.userId },
    );
  }
}

@Module({ imports: [FinanceModule], controllers: [ReservationsController] })
export class ReservationsModule {}
