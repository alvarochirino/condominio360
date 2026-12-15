import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ParcelStatus, Prisma } from '@prisma/client';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { RealtimeEvent, type Parcel } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles, RequireModule } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

const include = { unit: { select: { code: true } } } satisfies Prisma.ParcelInclude;
function toParcel(p: Prisma.ParcelGetPayload<{ include: typeof include }>): Parcel {
  return {
    id: p.id,
    unitId: p.unitId,
    unitCode: p.unit.code,
    carrier: p.carrier,
    description: p.description,
    recipientName: p.recipientName,
    status: p.status,
    receivedAt: p.receivedAt.toISOString(),
    deliveredAt: p.deliveredAt?.toISOString() ?? null,
    deliveredTo: p.deliveredTo,
  };
}

class CreateParcelDto {
  @IsString() unitId: string;
  @IsString() @MinLength(2) @MaxLength(200) description: string;
  @IsOptional() @IsString() @MaxLength(60) carrier?: string;
  @IsOptional() @IsString() @MaxLength(80) recipientName?: string;
}

class DeliverDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) deliveredTo?: string;
}

@ApiTags('parcels')
@ApiBearerAuth()
@RequireModule('ACCESS')
@Controller('parcels')
export class ParcelsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Get()
  async list(@Ctx() ctx: RequestContext, @Query('status') status?: ParcelStatus, @Query('mine') mine?: string) {
    const onlyMine = mine === 'true' || !(ctx.isStaff || ctx.isGuard);
    const rows = await this.prisma.parcel.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(onlyMine ? { unitId: { in: ctx.unitIds } } : {}),
        ...(status ? { status } : {}),
      },
      include,
      orderBy: { receivedAt: 'desc' },
      take: 200,
    });
    return rows.map(toParcel);
  }

  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateParcelDto) {
    const unit = await this.prisma.unit.findFirst({ where: { id: dto.unitId, condominiumId: ctx.condominiumId } });
    if (!unit) throw new NotFoundException('Unidad no encontrada');
    const p = await this.prisma.parcel.create({
      data: { ...dto, condominiumId: ctx.condominiumId, receivedById: ctx.userId },
      include,
    });
    const dtoOut = toParcel(p);
    this.realtime.toCondominium(ctx.condominiumId, RealtimeEvent.PARCEL_RECEIVED, dtoOut);
    await this.notifications.toUnit(unit.id, {
      condominiumId: ctx.condominiumId,
      title: 'Tenés un paquete en portería',
      body: `${dto.carrier ? dto.carrier + ': ' : ''}${dto.description}`,
      data: { screen: 'parcels', parcelId: p.id },
    });
    await this.audit.log(ctx, 'PARCEL_RECEIVED', 'Parcel', p.id);
    return dtoOut;
  }

  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  @Post(':id/deliver')
  async deliver(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: DeliverDto) {
    const p = await this.prisma.parcel.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!p) throw new NotFoundException();
    if (p.status === 'DELIVERED') throw new BadRequestException('El paquete ya fue entregado');
    const updated = await this.prisma.parcel.update({
      where: { id },
      data: { status: 'DELIVERED', deliveredAt: new Date(), deliveredTo: dto.deliveredTo },
      include,
    });
    await this.audit.log(ctx, 'PARCEL_DELIVERED', 'Parcel', id, { to: dto.deliveredTo });
    return toParcel(updated);
  }
}

@Module({ controllers: [ParcelsController] })
export class ParcelsModule {}
