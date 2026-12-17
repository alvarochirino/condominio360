import { BadRequestException, Body, Controller, ForbiddenException, Get, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ParcelOptionKind, ParcelStatus, Prisma } from '@prisma/client';
import { IsBoolean, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { RealtimeEvent, type Parcel, type ParcelOption } from '@condominio360/shared';
import { signedFileUrl } from '../files/file-sign';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles, RequireModule } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

const include = { unit: { select: { code: true } }, receivedBy: { select: { fullName: true } } } satisfies Prisma.ParcelInclude;

/** Código de retiro corto (prototipo `P-4821`). */
function pickupCode() {
  return 'P-' + String(1000 + Math.floor(Math.random() * 9000));
}
const toOption = (o: Prisma.ParcelOptionGetPayload<object>): ParcelOption => ({
  id: o.id,
  kind: o.kind,
  label: o.label,
  freeText: o.freeText,
  sortOrder: o.sortOrder,
  active: o.active,
});

function toParcel(p: Prisma.ParcelGetPayload<{ include: typeof include }>, photoUrl: string | null = null): Parcel {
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
    pickupCode: p.pickupCode,
    receivedByName: p.receivedBy?.fullName ?? null,
    optionId: p.optionId,
    photoUrl,
  };
}

export class CreateParcelDto {
  @IsString() unitId: string;
  /** Opción de descripción de la lista; si es «Otro», el texto va en `description`. */
  @IsOptional() @IsString() optionId?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(200) description?: string;
  @IsOptional() @IsString() carrierOptionId?: string;
  @IsOptional() @IsString() @MaxLength(60) carrier?: string;
  @IsOptional() @IsString() @MaxLength(80) recipientName?: string;
  @IsOptional() @IsString() photoFileId?: string;
}

export class ParcelOptionDto {
  @IsEnum(ParcelOptionKind) kind: ParcelOptionKind;
  @IsString() @MinLength(2) @MaxLength(60) label: string;
  @IsOptional() @IsBoolean() freeText?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
}

export class UpdateParcelOptionDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(60) label?: string;
  @IsOptional() @IsBoolean() freeText?: boolean;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
  @IsOptional() @IsBoolean() active?: boolean;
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
    private readonly cfg: ConfigService,
  ) {}

  /** URL firmada de la foto (vence en 24 h; la del aviso push, en 7 días). */
  private photoUrl(fileId: string | null, ttlSeconds?: number) {
    if (!fileId) return null;
    return signedFileUrl(this.cfg.get<string>('publicUrl') ?? '', this.cfg.get<string>('jwt.accessSecret') ?? '', fileId, ttlSeconds);
  }
  private out(p: Prisma.ParcelGetPayload<{ include: typeof include }>) {
    return toParcel(p, this.photoUrl(p.photoFileId));
  }

  // ---------- Opciones de paquetería (fase 9) ----------

  @Get('options')
  async options(@Ctx() ctx: RequestContext, @Query('all') all?: string) {
    const rows = await this.prisma.parcelOption.findMany({
      where: { condominiumId: ctx.condominiumId, ...(all === 'true' && ctx.isStaff ? {} : { active: true }) },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }, { label: 'asc' }],
    });
    return rows.map(toOption);
  }

  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @Post('options')
  async createOption(@Ctx() ctx: RequestContext, @Body() dto: ParcelOptionDto) {
    const o = await this.prisma.parcelOption.create({ data: { ...dto, label: dto.label.trim(), condominiumId: ctx.condominiumId } });
    await this.audit.log(ctx, 'PARCEL_OPTION_CREATED', 'ParcelOption', o.id, { label: o.label });
    return toOption(o);
  }

  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @Patch('options/:id')
  async updateOption(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: UpdateParcelOptionDto) {
    const found = await this.prisma.parcelOption.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!found) throw new NotFoundException('Opción no encontrada');
    const o = await this.prisma.parcelOption.update({ where: { id }, data: { ...dto, label: dto.label?.trim() } });
    await this.audit.log(ctx, 'PARCEL_OPTION_UPDATED', 'ParcelOption', id, { label: o.label, ...dto });
    return toOption(o);
  }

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
    return rows.map((p) => this.out(p));
  }

  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateParcelDto) {
    const unit = await this.prisma.unit.findFirst({ where: { id: dto.unitId, condominiumId: ctx.condominiumId } });
    if (!unit) throw new NotFoundException('Unidad no encontrada');
    const condo = await this.prisma.condominium.findUniqueOrThrow({ where: { id: ctx.condominiumId }, select: { parcelPhotoRequired: true } });

    const pickOption = async (id: string | undefined, kind: ParcelOptionKind) => {
      if (!id) return null;
      const o = await this.prisma.parcelOption.findFirst({ where: { id, kind, condominiumId: ctx.condominiumId, active: true } });
      if (!o) throw new BadRequestException(kind === 'DESCRIPCION' ? 'Esa descripción no está en la lista' : 'Esa empresa no está en la lista');
      return o;
    };
    const descOpt = await pickOption(dto.optionId, 'DESCRIPCION');
    const carrierOpt = await pickOption(dto.carrierOptionId, 'EMPRESA');
    const description = descOpt && !descOpt.freeText ? descOpt.label : dto.description?.trim();
    if (!description || description.length < 2) throw new BadRequestException('Elegí qué llegó o escribilo');
    const carrier = carrierOpt && !carrierOpt.freeText ? carrierOpt.label : dto.carrier?.trim() || null;

    // La foto la saca quien registra: tiene que ser una imagen de este condominio, subida por él y sin usar.
    if (dto.photoFileId) {
      const f = await this.prisma.fileObject.findFirst({ where: { id: dto.photoFileId, condominiumId: ctx.condominiumId } });
      if (!f || f.uploadedById !== ctx.userId) throw new ForbiddenException('La foto no es tuya o no es de este condominio');
      if (!f.mimeType.startsWith('image/')) throw new BadRequestException('La foto tiene que ser una imagen');
      if (await this.prisma.parcel.count({ where: { photoFileId: f.id } })) throw new BadRequestException('Esa foto ya es de otro paquete');
    } else if (condo.parcelPhotoRequired && ctx.isGuard && !ctx.isStaff) {
      throw new BadRequestException('Sacale una foto al paquete antes de registrarlo');
    }

    const p = await this.prisma.$transaction(async (tx) => {
      if (dto.photoFileId) await tx.fileObject.update({ where: { id: dto.photoFileId }, data: { private: true } });
      return tx.parcel.create({
        data: {
          condominiumId: ctx.condominiumId,
          unitId: unit.id,
          description,
          carrier,
          recipientName: dto.recipientName,
          optionId: descOpt?.id,
          photoFileId: dto.photoFileId,
          receivedById: ctx.userId,
          pickupCode: await this.freeCode(),
        },
        include,
      });
    });
    const dtoOut = this.out(p);
    this.realtime.toCondominium(ctx.condominiumId, RealtimeEvent.PARCEL_RECEIVED, dtoOut);
    const pushPhoto = this.photoUrl(p.photoFileId, 7 * 24 * 3600);
    await this.notifications.toUnit(unit.id, {
      category: 'paquetes',
      condominiumId: ctx.condominiumId,
      title: 'Tenés un paquete en portería',
      body: `${carrier ? carrier + ': ' : ''}${description}${p.pickupCode ? ' · código ' + p.pickupCode : ''}`,
      data: { screen: 'parcels', parcelId: p.id, carrier, description, pickupCode: p.pickupCode, ...(pushPhoto ? { photoUrl: pushPhoto } : {}) },
    });
    await this.audit.log(ctx, 'PARCEL_RECEIVED', 'Parcel', p.id, { photo: !!p.photoFileId });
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
    return this.out(updated);
  }

  /**
   * Retiro desde la app (prototipo «Simular retiro en portería»): el residente muestra su código y confirma
   * el retiro de un paquete de su unidad. Queda auditado como retirado por el residente.
   */
  @Post(':id/pickup')
  async pickup(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const p = await this.prisma.parcel.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!p) throw new NotFoundException();
    ctx.assertUnitAccess(p.unitId);
    if (p.status === 'DELIVERED') throw new BadRequestException('El paquete ya fue entregado');
    const me = await this.prisma.user.findUniqueOrThrow({ where: { id: ctx.userId }, select: { fullName: true } });
    const updated = await this.prisma.parcel.update({
      where: { id },
      data: { status: 'DELIVERED', deliveredAt: new Date(), deliveredTo: me.fullName },
      include,
    });
    await this.audit.log(ctx, 'PARCEL_PICKED_UP', 'Parcel', id, { code: p.pickupCode });
    return this.out(updated);
  }

  private async freeCode() {
    for (let i = 0; i < 20; i++) {
      const c = pickupCode();
      if (!(await this.prisma.parcel.findUnique({ where: { pickupCode: c } }))) return c;
    }
    return 'P-' + Date.now().toString().slice(-6);
  }
}

@Module({ controllers: [ParcelsController] })
export class ParcelsModule {}
