import { Body, Controller, Delete, Get, HttpCode, Module, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AnnouncementType, type Announcement as Row } from '@prisma/client';
import { IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import type { Announcement, AnnouncementDate } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

function toAnnouncement(a: Row): Announcement {
  return {
    id: a.id,
    type: a.type,
    title: a.title,
    body: a.body,
    imageUrl: a.imageUrl,
    ctaLabel: a.ctaLabel,
    ctaAction: a.ctaAction,
    progress: a.progress,
    art: a.art,
    dates: Array.isArray(a.dates) ? (a.dates as unknown as AnnouncementDate[]) : [],
    details: a.details,
    responsible: a.responsible,
    startsAt: a.startsAt?.toISOString() ?? null,
    endsAt: a.endsAt?.toISOString() ?? null,
    visible: a.visible,
    sortOrder: a.sortOrder,
  };
}

class AnnouncementDto {
  @IsOptional() @IsEnum(AnnouncementType) type?: AnnouncementType;
  @IsOptional() @IsString() @MaxLength(100) title?: string;
  @IsOptional() @IsString() @MaxLength(1000) body?: string;
  @IsOptional() @IsString() imageUrl?: string;
  @IsOptional() @IsString() @MaxLength(30) ctaLabel?: string;
  @IsOptional() @IsString() @MaxLength(60) ctaAction?: string;
  @IsOptional() @IsInt() @Min(0) @Max(100) progress?: number;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @IsDateString() endsAt?: string;
  @IsOptional() @IsBoolean() visible?: boolean;
  @IsOptional() @IsInt() sortOrder?: number;
}

/** Publicaciones del carrusel de portada de la app (alquileres, obras, eventos, fechas de pago). */
@ApiTags('announcements')
@ApiBearerAuth()
@Controller('announcements')
export class AnnouncementsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get()
  async list(@Ctx() ctx: RequestContext, @Query('all') all?: string) {
    const now = new Date();
    const showAll = all === 'true' && ctx.isStaff;
    const rows = await this.prisma.announcement.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(showAll
          ? {}
          : {
              visible: true,
              AND: [
                // En eventos y obras `startsAt` es la fecha del evento (alimenta «Lo que viene»): se anuncian antes.
                { OR: [{ startsAt: null }, { startsAt: { lte: now } }, { type: { in: ['EVENTO', 'OBRA'] } }] },
                { OR: [{ endsAt: null }, { endsAt: { gte: now } }] },
              ],
            }),
      },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    return rows.map(toAnnouncement);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: AnnouncementDto) {
    const a = await this.prisma.announcement.create({
      data: {
        condominiumId: ctx.condominiumId,
        type: dto.type ?? 'AVISO',
        title: dto.title ?? 'Nueva publicación',
        body: dto.body ?? '',
        imageUrl: dto.imageUrl,
        ctaLabel: dto.ctaLabel,
        ctaAction: dto.ctaAction,
        progress: dto.progress,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        visible: dto.visible ?? true,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
    await this.audit.log(ctx, 'ANNOUNCEMENT_CREATED', 'Announcement', a.id);
    return toAnnouncement(a);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch(':id')
  async update(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: AnnouncementDto) {
    const exists = await this.prisma.announcement.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!exists) throw new NotFoundException();
    const a = await this.prisma.announcement.update({
      where: { id },
      data: {
        ...dto,
        startsAt: dto.startsAt === undefined ? undefined : new Date(dto.startsAt),
        endsAt: dto.endsAt === undefined ? undefined : new Date(dto.endsAt),
      },
    });
    await this.audit.log(ctx, 'ANNOUNCEMENT_UPDATED', 'Announcement', id);
    return toAnnouncement(a);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const r = await this.prisma.announcement.deleteMany({ where: { id, condominiumId: ctx.condominiumId } });
    if (!r.count) throw new NotFoundException();
    await this.audit.log(ctx, 'ANNOUNCEMENT_DELETED', 'Announcement', id);
  }

  /** "Me interesa" / "Confirmo asistencia": avisa a la administración. */
  @Post(':id/interest')
  @HttpCode(200)
  async interest(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const a = await this.prisma.announcement.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!a) throw new NotFoundException();
    const unit = ctx.unitIds[0]
      ? await this.prisma.unit.findUnique({ where: { id: ctx.unitIds[0] }, select: { code: true } })
      : null;
    await this.notifications.toRoles(ctx.condominiumId, ['ADMINISTRADOR'], {
      title: `Interés en: ${a.title}`,
      body: `${ctx.user.fullName}${unit ? ' (Unidad ' + unit.code + ')' : ''} respondió a la publicación.`,
      data: { screen: 'announcements', announcementId: id },
    });
    await this.audit.log(ctx, 'ANNOUNCEMENT_INTEREST', 'Announcement', id);
    return { ok: true };
  }
}

@Module({ controllers: [AnnouncementsController] })
export class AnnouncementsModule {}
