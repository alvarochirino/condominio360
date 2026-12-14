import { Body, Controller, Get, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, TicketPriority, TicketStatus } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { LABELS, type MaintenanceTicket } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

export const ticketInclude = {
  unit: { select: { code: true } },
  reportedBy: { select: { fullName: true } },
  assignedTo: { select: { fullName: true } },
} satisfies Prisma.MaintenanceTicketInclude;

export function toTicket(t: Prisma.MaintenanceTicketGetPayload<{ include: typeof ticketInclude }>): MaintenanceTicket {
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    location: t.location,
    priority: t.priority,
    status: t.status,
    unitCode: t.unit?.code ?? null,
    reportedByName: t.reportedBy?.fullName ?? null,
    assignedToName: t.assignedTo?.fullName ?? null,
    source: t.source,
    createdAt: t.createdAt.toISOString(),
    updatedAt: t.updatedAt.toISOString(),
  };
}

class CreateTicketDto {
  @IsString() @MinLength(3) @MaxLength(120) title: string;
  @IsString() @MinLength(3) @MaxLength(2000) description: string;
  @IsOptional() @IsEnum(TicketPriority) priority?: TicketPriority;
  @IsOptional() @IsString() @MaxLength(120) location?: string;
  @IsOptional() @IsString() unitId?: string;
}

class UpdateTicketDto {
  @IsOptional() @IsEnum(TicketStatus) status?: TicketStatus;
  @IsOptional() @IsEnum(TicketPriority) priority?: TicketPriority;
  @IsOptional() @IsString() assignedToId?: string | null;
}

@ApiTags('maintenance')
@ApiBearerAuth()
@Controller('maintenance/tickets')
export class MaintenanceController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get()
  async list(@Ctx() ctx: RequestContext, @Query('status') status?: TicketStatus, @Query('mine') mine?: string) {
    const onlyMine = mine === 'true' || !ctx.isStaff;
    const rows = await this.prisma.maintenanceTicket.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(onlyMine ? { OR: [{ reportedById: ctx.userId }, { unitId: { in: ctx.unitIds } }] } : {}),
        ...(status ? { status } : {}),
      },
      include: ticketInclude,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 300,
    });
    return rows.map(toTicket);
  }

  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateTicketDto) {
    const unitId = dto.unitId ? ctx.resolveUnit(dto.unitId) : ctx.unitIds[0] ?? null;
    const t = await this.prisma.maintenanceTicket.create({
      data: {
        condominiumId: ctx.condominiumId,
        title: dto.title,
        description: dto.description,
        priority: dto.priority ?? 'MEDIUM',
        location: dto.location,
        unitId,
        reportedById: ctx.userId,
      },
      include: ticketInclude,
    });
    await this.notifications.toRoles(ctx.condominiumId, ['ADMINISTRADOR', 'TECNICO'], {
      title: 'Nuevo ticket de mantenimiento',
      body: `${t.title}${t.unit ? ' – Unidad ' + t.unit.code : ''}`,
      data: { screen: 'maintenance', ticketId: t.id },
    });
    await this.audit.log(ctx, 'TICKET_CREATED', 'MaintenanceTicket', t.id);
    return toTicket(t);
  }

  @Patch(':id')
  async update(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: UpdateTicketDto) {
    const t = await this.prisma.maintenanceTicket.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!t) throw new NotFoundException();
    // Un residente sólo puede cerrar sus propios tickets.
    if (!ctx.isStaff) {
      if (t.reportedById !== ctx.userId || dto.status !== 'CLOSED' || dto.assignedToId !== undefined || dto.priority) {
        throw new NotFoundException();
      }
    }
    const updated = await this.prisma.maintenanceTicket.update({
      where: { id },
      data: {
        ...(dto.status ? { status: dto.status } : {}),
        ...(dto.priority ? { priority: dto.priority } : {}),
        ...(dto.assignedToId !== undefined ? { assignedToId: dto.assignedToId } : {}),
      },
      include: ticketInclude,
    });
    if (dto.status && dto.status !== t.status && t.reportedById && t.reportedById !== ctx.userId) {
      await this.notifications.toUsers([t.reportedById], {
        condominiumId: ctx.condominiumId,
        title: 'Actualización de tu ticket',
        body: `${t.title}: ${LABELS.ticketStatus[dto.status]}`,
        data: { screen: 'maintenance', ticketId: id },
      });
    }
    await this.audit.log(ctx, 'TICKET_UPDATED', 'MaintenanceTicket', id, { ...dto });
    return toTicket(updated);
  }
}

@Module({ controllers: [MaintenanceController] })
export class MaintenanceModule {}
