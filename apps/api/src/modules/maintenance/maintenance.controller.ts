import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TicketKind, TicketPriority, TicketStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { LABELS, type Asset } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles, RequireModule } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SmartChargeModule } from '../smartcharge/smartcharge.module';
import { SmartChargeService } from '../smartcharge/smartcharge.service';
import { nextTicketNumber, ticketInclude, toTicket } from './tickets';

export { ticketInclude, toTicket } from './tickets';

const DAY_MS = 86_400_000;

class CreateTicketDto {
  @IsString() @MinLength(3) @MaxLength(120) title: string;
  @IsString() @MinLength(3) @MaxLength(2000) description: string;
  @IsOptional() @IsEnum(TicketPriority) priority?: TicketPriority;
  @IsOptional() @IsString() @MaxLength(120) location?: string;
  @IsOptional() @IsString() unitId?: string;
  /** Orden de trabajo sobre un activo (sólo administración). */
  @IsOptional() @IsString() assetId?: string;
  @IsOptional() @IsEnum(TicketKind) kind?: TicketKind;
}

class UpdateTicketDto {
  @IsOptional() @IsEnum(TicketStatus) status?: TicketStatus;
  @IsOptional() @IsEnum(TicketPriority) priority?: TicketPriority;
  @IsOptional() @IsString() assignedToId?: string | null;
  @IsOptional() @IsString() @MaxLength(80) provider?: string | null;
}

@ApiTags('maintenance')
@ApiBearerAuth()
@RequireModule('FACILITY')
@Controller('maintenance')
export class MaintenanceController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly smartcharge: SmartChargeService,
  ) {}

  @Get('tickets')
  async list(@Ctx() ctx: RequestContext, @Query('status') status?: TicketStatus, @Query('mine') mine?: string) {
    const onlyMine = mine === 'true' || !ctx.isStaff;
    const rows = await this.prisma.maintenanceTicket.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(onlyMine ? { OR: [{ reportedById: ctx.userId }, { unitId: { in: ctx.unitIds } }] } : {}),
        ...(status ? { status } : {}),
      },
      include: ticketInclude,
      orderBy: [{ createdAt: 'desc' }],
      take: 300,
    });
    return rows.map(toTicket);
  }

  @Post('tickets')
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateTicketDto) {
    let assetId: string | null = null;
    let chargerId: string | null = null;
    if (dto.assetId) {
      if (!ctx.isStaff) throw new NotFoundException();
      const asset = await this.prisma.asset.findFirst({ where: { id: dto.assetId, condominiumId: ctx.condominiumId } });
      if (!asset) throw new BadRequestException('Activo no encontrado');
      assetId = asset.id;
      chargerId = asset.chargerId;
    }
    const unitId = assetId ? null : dto.unitId ? ctx.resolveUnit(dto.unitId) : ctx.unitIds[0] ?? null;
    const t = await this.prisma.$transaction(async (tx) =>
      tx.maintenanceTicket.create({
        data: {
          condominiumId: ctx.condominiumId,
          number: await nextTicketNumber(tx, ctx.condominiumId),
          title: dto.title,
          description: dto.description,
          priority: dto.priority ?? 'MEDIUM',
          kind: dto.kind ?? 'CORRECTIVE',
          location: dto.location,
          unitId,
          assetId,
          chargerId,
          reportedById: ctx.userId,
        },
        include: ticketInclude,
      }),
    );
    await this.notifications.toRoles(ctx.condominiumId, ['ADMINISTRADOR', 'TECNICO'], {
      title: 'Nuevo ticket de mantenimiento',
      body: `${t.title}${t.unit ? ' – Unidad ' + t.unit.code : ''}${t.asset ? ' – ' + t.asset.name : ''}`,
      data: { screen: 'maintenance', ticketId: t.id },
    });
    await this.audit.log(ctx, 'TICKET_CREATED', 'MaintenanceTicket', t.id, { number: t.number, assetId });
    return toTicket(t);
  }

  @Patch('tickets/:id')
  async update(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: UpdateTicketDto) {
    const t = await this.prisma.maintenanceTicket.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!t) throw new NotFoundException();
    // Un residente sólo puede cerrar sus propios tickets.
    if (!ctx.isStaff) {
      if (
        t.reportedById !== ctx.userId ||
        dto.status !== 'CLOSED' ||
        dto.assignedToId !== undefined ||
        dto.priority ||
        dto.provider !== undefined
      ) {
        throw new NotFoundException();
      }
    }
    const closing = !!dto.status && ['RESOLVED', 'CLOSED'].includes(dto.status) && !['RESOLVED', 'CLOSED'].includes(t.status);
    const now = new Date();
    await this.prisma.maintenanceTicket.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(closing ? { closedAt: now } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId } : {}),
        ...(dto.provider !== undefined ? { provider: dto.provider || null } : {}),
      },
    });
    if (closing) {
      // Una OT cerrada reinicia la frecuencia del activo y lo devuelve a operación.
      if (t.assetId) {
        await this.prisma.asset.update({ where: { id: t.assetId }, data: { lastServiceAt: now, status: 'OPERATIONAL' } });
      }
      // Orden de un cargador: el equipo vuelve a quedar disponible en Movilidad eléctrica.
      if (t.chargerId) {
        await this.smartcharge.repair(ctx, t.chargerId);
      }
    }
    if (dto.status && dto.status !== t.status && t.reportedById && t.reportedById !== ctx.userId) {
      await this.notifications.toUsers([t.reportedById], {
        condominiumId: ctx.condominiumId,
        title: 'Actualización de tu ticket',
        body: `${t.title}: ${LABELS.ticketStatus[dto.status]}`,
        data: { screen: 'maintenance', ticketId: id },
      });
    }
    await this.audit.log(ctx, 'TICKET_UPDATED', 'MaintenanceTicket', id, { ...dto });
    const updated = await this.prisma.maintenanceTicket.findUniqueOrThrow({ where: { id }, include: ticketInclude });
    return toTicket(updated);
  }

  /** Inventario de activos con su próximo mantenimiento preventivo. */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO', 'CONTADOR')
  @Get('assets')
  async assets(@Ctx() ctx: RequestContext): Promise<Asset[]> {
    const rows = await this.prisma.asset.findMany({
      where: { condominiumId: ctx.condominiumId, active: true },
      orderBy: { code: 'asc' },
    });
    return rows.map((a) => {
      const base = a.lastServiceAt ?? a.createdAt;
      return {
        id: a.id,
        code: a.code,
        name: a.name,
        category: a.category,
        periodDays: a.periodDays,
        location: a.location,
        status: a.status,
        lastServiceAt: a.lastServiceAt?.toISOString() ?? null,
        nextDueAt: new Date(base.getTime() + a.periodDays * DAY_MS).toISOString(),
        warrantyUntil: a.warrantyUntil?.toISOString() ?? null,
        chargerId: a.chargerId,
      };
    });
  }
}

@Module({ imports: [SmartChargeModule], controllers: [MaintenanceController] })
export class MaintenanceModule {}
