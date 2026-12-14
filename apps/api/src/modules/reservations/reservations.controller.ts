import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { LABELS, type Reservation } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles } from '../../common/decorators';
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
  };
}

class CreateAreaDto {
  @IsString() @MaxLength(80) name: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsInt() @Min(1) capacity?: number;
  @IsOptional() @IsInt() @Min(0) priceCents?: number;
  @IsOptional() @IsBoolean() requiresApproval?: boolean;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) openTime?: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}$/) closeTime?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) photos?: string[];
}

class CreateReservationDto {
  @IsString() commonAreaId: string;
  @IsOptional() @IsString() unitId?: string;
  @IsDateString() startsAt: string;
  @IsDateString() endsAt: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

class StatusDto {
  @IsIn(['APPROVED', 'REJECTED']) status: 'APPROVED' | 'REJECTED';
}

/** Hora local HH:MM de una fecha en la zona del condominio. */
function localHHMM(d: Date, tz: string) {
  return new Intl.DateTimeFormat('es-BO', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
}

@ApiTags('reservations')
@ApiBearerAuth()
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
      orderBy: { name: 'asc' },
    });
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
  async updateArea(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: CreateAreaDto) {
    const r = await this.prisma.commonArea.updateMany({ where: { id, condominiumId: ctx.condominiumId }, data: dto });
    if (!r.count) throw new NotFoundException();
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
    const area = await this.prisma.commonArea.findFirst({ where: { id: dto.commonAreaId, condominiumId: ctx.condominiumId, active: true } });
    if (!area) throw new NotFoundException('Área no disponible');
    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) throw new BadRequestException('La hora de fin debe ser posterior al inicio');
    if (startsAt < new Date()) throw new BadRequestException('No se puede reservar en el pasado');
    const condo = await this.prisma.condominium.findUniqueOrThrow({ where: { id: ctx.condominiumId } });
    const s = localHHMM(startsAt, condo.timezone);
    const e = localHHMM(endsAt, condo.timezone);
    if (s < area.openTime || (e > area.closeTime && e !== '00:00')) {
      throw new BadRequestException(`Horario permitido: ${area.openTime} a ${area.closeTime}`);
    }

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
        if (overlap) throw new ConflictException('El horario ya está reservado');
        return tx.reservation.create({
          data: {
            condominiumId: ctx.condominiumId,
            commonAreaId: area.id,
            unitId,
            userId: ctx.userId,
            startsAt,
            endsAt,
            notes: dto.notes,
            status: area.requiresApproval ? 'PENDING' : 'APPROVED',
          },
          include,
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );

    if (reservation.status === 'APPROVED') await this.billReservation(reservation.id);
    if (reservation.status === 'PENDING') {
      await this.notifications.toRoles(ctx.condominiumId, ['ADMINISTRADOR'], {
        title: 'Reserva por aprobar',
        body: `${area.name} – Unidad ${reservation.unit.code}`,
        data: { screen: 'reservations', reservationId: reservation.id },
      });
    }
    await this.audit.log(ctx, 'RESERVATION_CREATED', 'Reservation', reservation.id);
    return toReservation(reservation);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('reservations/:id/status')
  async setStatus(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: StatusDto) {
    const r = await this.prisma.reservation.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!r) throw new NotFoundException();
    if (r.status !== 'PENDING') throw new BadRequestException('La reserva ya fue procesada');
    const updated = await this.prisma.reservation.update({ where: { id }, data: { status: dto.status }, include });
    if (dto.status === 'APPROVED') await this.billReservation(id);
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
    const updated = await this.prisma.reservation.update({ where: { id }, data: { status: 'CANCELLED' }, include });
    await this.audit.log(ctx, 'RESERVATION_CANCELLED', 'Reservation', id);
    return toReservation(updated);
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
