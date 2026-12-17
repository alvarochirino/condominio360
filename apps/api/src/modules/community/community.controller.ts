import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Module, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EventKind, Prisma, ServiceRequestStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsArray, IsBoolean, IsDateString, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { RealtimeEvent, SERVICE_CATEGORIES, SERVICE_CATEGORY_KEYS, URGENT_TIME, type Camera, type CommunityEvent, type NotificationPrefs, type SecurityIncident, type ServiceCategoryKey, type ServiceItem, type ServiceRequest } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { FinanceModule } from '../finance/finance.module';
import { FinanceService } from '../finance/finance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';

// ---------------------------------------------------------------- Agenda

const evInclude = { attendees: { select: { userId: true } } } satisfies Prisma.CommunityEventInclude;
function toEvent(e: Prisma.CommunityEventGetPayload<{ include: typeof evInclude }>, userId: string): CommunityEvent {
  return {
    id: e.id,
    kind: e.kind,
    title: e.title,
    place: e.place,
    startsAt: e.startsAt.toISOString(),
    timeLabel: e.timeLabel,
    agendaItems: e.agendaItems,
    going: e.attendees.some((a) => a.userId === userId),
    goingCount: e.attendees.length,
  };
}

class EventDto {
  @IsIn(Object.values(EventKind)) kind: EventKind;
  @IsString() @MinLength(3) @MaxLength(120) title: string;
  @IsString() @MaxLength(160) place: string;
  @IsDateString() startsAt: string;
  @Matches(/^\d{2}:\d{2}(–\d{2}:\d{2})?$/) timeLabel: string;
  @IsOptional() @IsArray() @IsString({ each: true }) agendaItems?: string[];
}
class EventPatchDto {
  @IsOptional() @IsIn(Object.values(EventKind)) kind?: EventKind;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(120) title?: string;
  @IsOptional() @IsString() @MaxLength(160) place?: string;
  @IsOptional() @IsDateString() startsAt?: string;
  @IsOptional() @Matches(/^\d{2}:\d{2}(–\d{2}:\d{2})?$/) timeLabel?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) agendaItems?: string[];
}
class GoingDto {
  @IsBoolean() going: boolean;
}

/** Agenda del condominio (prototipo `P.agenda`, `event`, `going`). */
@ApiTags('agenda')
@ApiBearerAuth()
@Controller('agenda')
export class AgendaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  @Get()
  async list(@Ctx() ctx: RequestContext, @Query('all') all?: string) {
    // Desde el inicio del día (La Paz, UTC−4): lo de hoy sigue apareciendo.
    const today = new Date(Date.now() - 4 * 3_600_000);
    const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate(), 4));
    const rows = await this.prisma.communityEvent.findMany({
      where: { condominiumId: ctx.condominiumId, ...(all === 'true' && ctx.isStaff ? {} : { startsAt: { gte: from } }) },
      include: evInclude,
      orderBy: { startsAt: 'asc' },
    });
    return rows.map((e) => toEvent(e, ctx.userId));
  }

  @Post(':id/going')
  @HttpCode(200)
  async going(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: GoingDto) {
    const e = await this.prisma.communityEvent.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!e) throw new NotFoundException();
    if (e.kind === 'AVISO') throw new BadRequestException('Los avisos no llevan confirmación');
    if (dto.going) {
      await this.prisma.eventAttendance.upsert({ where: { eventId_userId: { eventId: id, userId: ctx.userId } }, create: { eventId: id, userId: ctx.userId }, update: {} });
    } else {
      await this.prisma.eventAttendance.deleteMany({ where: { eventId: id, userId: ctx.userId } });
    }
    await this.audit.log(ctx, dto.going ? 'EVENT_GOING' : 'EVENT_NOT_GOING', 'CommunityEvent', id);
    return toEvent(await this.prisma.communityEvent.findUniqueOrThrow({ where: { id }, include: evInclude }), ctx.userId);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: EventDto) {
    const e = await this.prisma.communityEvent.create({
      data: { ...dto, startsAt: new Date(dto.startsAt), agendaItems: dto.agendaItems ?? [], condominiumId: ctx.condominiumId },
      include: evInclude,
    });
    await this.audit.log(ctx, 'EVENT_CREATED', 'CommunityEvent', e.id, { title: e.title });
    const residents = await this.prisma.membership.findMany({ where: { condominiumId: ctx.condominiumId, role: 'RESIDENTE', active: true }, select: { userId: true } });
    await this.notifications.toUsers(
      residents.map((r) => r.userId),
      { category: 'agenda', condominiumId: ctx.condominiumId, title: e.kind === 'AVISO' ? 'Nuevo aviso' : 'Nueva actividad en la agenda', body: `${e.title} · ${e.timeLabel}`, data: { screen: 'agenda', eventId: e.id } },
    );
    return toEvent(e, ctx.userId);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch(':id')
  async update(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: EventPatchDto) {
    const e = await this.prisma.communityEvent.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!e) throw new NotFoundException();
    const u = await this.prisma.communityEvent.update({
      where: { id },
      data: { ...dto, ...(dto.startsAt ? { startsAt: new Date(dto.startsAt) } : {}) },
      include: evInclude,
    });
    await this.audit.log(ctx, 'EVENT_UPDATED', 'CommunityEvent', id);
    return toEvent(u, ctx.userId);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Delete(':id')
  @HttpCode(204)
  async remove(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const r = await this.prisma.communityEvent.deleteMany({ where: { id, condominiumId: ctx.condominiumId } });
    if (r.count === 0) throw new NotFoundException();
    await this.audit.log(ctx, 'EVENT_DELETED', 'CommunityEvent', id);
  }
}

// ---------------------------------------------------------------- Avisos que querés recibir

const PREF_KEYS = ['pagos', 'paquetes', 'agenda', 'ev', 'verde', 'seguridad'] as const;
class PrefsDto {
  @IsOptional() @IsBoolean() pagos?: boolean;
  @IsOptional() @IsBoolean() paquetes?: boolean;
  @IsOptional() @IsBoolean() agenda?: boolean;
  @IsOptional() @IsBoolean() ev?: boolean;
  @IsOptional() @IsBoolean() verde?: boolean;
  @IsOptional() @IsBoolean() seguridad?: boolean;
}

/** «Avisos que querés recibir» (prototipo `P.perfil`, `pref`). El filtro se aplica en `NotificationsService`. */
@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications/preferences')
export class NotificationPrefsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@Ctx() ctx: RequestContext): Promise<NotificationPrefs> {
    const p = await this.prisma.notificationPreference.findUnique({ where: { userId_condominiumId: { userId: ctx.userId, condominiumId: ctx.condominiumId } } });
    return Object.fromEntries(PREF_KEYS.map((k) => [k, p ? p[k] : true])) as NotificationPrefs;
  }

  @Put()
  async set(@Ctx() ctx: RequestContext, @Body() dto: PrefsDto): Promise<NotificationPrefs> {
    const key = { userId_condominiumId: { userId: ctx.userId, condominiumId: ctx.condominiumId } };
    await this.prisma.notificationPreference.upsert({ where: key, create: { userId: ctx.userId, condominiumId: ctx.condominiumId, ...dto }, update: dto });
    return this.get(ctx);
  }
}

// ---------------------------------------------------------------- Servicios pa’ tu casa

function toItem(s: Prisma.ServiceCatalogGetPayload<object>): ServiceItem {
  return { id: s.id, name: s.name, provider: s.provider, priceCents: s.priceCents, unitLabel: s.unitLabel, icon: s.icon, active: s.active, category: s.category as ServiceCategoryKey };
}
/** La categoría de asistencia inmediata no lleva fecha ni hora: se atiende lo antes posible. */
export const isUrgentCategory = (c: string) => SERVICE_CATEGORIES.some((x) => x.key === c && x.urgent);
/** Fecha de hoy en Bolivia (UTC−4). */
const todayLaPaz = () => new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10);
const reqInclude = { service: true, unit: { select: { code: true } } } satisfies Prisma.ServiceRequestInclude;
function toRequest(r: Prisma.ServiceRequestGetPayload<{ include: typeof reqInclude }>): ServiceRequest {
  return {
    id: r.id,
    serviceId: r.serviceId,
    serviceName: r.service.name,
    provider: r.service.provider,
    icon: r.service.icon,
    unitCode: r.unit.code,
    date: r.date,
    time: r.time,
    notes: r.notes,
    status: r.status,
    priceCents: r.priceCents,
    rating: r.rating,
    createdAt: r.createdAt.toISOString(),
    category: r.service.category as ServiceCategoryKey,
    urgent: r.urgent,
  };
}

export class ItemDto {
  @IsString() @MinLength(3) @MaxLength(80) name: string;
  @IsString() @MinLength(2) @MaxLength(80) provider: string;
  @IsInt() @Min(0) priceCents: number;
  @IsString() @MaxLength(40) unitLabel: string;
  @IsOptional() @IsIn(['box', 'home', 'leaf', 'car', 'serv', 'visit']) icon?: string;
  @IsOptional() @IsIn(SERVICE_CATEGORY_KEYS) category?: ServiceCategoryKey;
  @IsOptional() @IsBoolean() active?: boolean;
}
class ItemPatchDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) provider?: string;
  @IsOptional() @IsInt() @Min(0) priceCents?: number;
  @IsOptional() @IsString() @MaxLength(40) unitLabel?: string;
  @IsOptional() @IsIn(['box', 'home', 'leaf', 'car', 'serv', 'visit']) icon?: string;
  @IsOptional() @IsIn(SERVICE_CATEGORY_KEYS) category?: ServiceCategoryKey;
  @IsOptional() @IsBoolean() active?: boolean;
}
export class RequestDto {
  @IsString() serviceId: string;
  @IsOptional() @IsString() unitId?: string;
  /** Obligatorias salvo en asistencia inmediata (se valida en el controlador). */
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
  @IsOptional() @IsIn(['08:00', '10:00', '14:00', '16:00', '18:00']) time?: string;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
}
class ReqStatusDto {
  @IsIn(['CONFIRMADO', 'CANCELADO']) status: 'CONFIRMADO' | 'CANCELADO';
}
class RateDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
}

/** Servicios pa’ tu casa (prototipo `P.servicios`, `svc`, `svcreq`, `svcdone`, `rate`). */
@ApiTags('services')
@ApiBearerAuth()
@RequireModule('COMMUNITY')
@Controller('services')
export class ServicesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly finance: FinanceService,
    private readonly realtime: RealtimeGateway,
  ) {}

  @Get()
  async catalog(@Ctx() ctx: RequestContext, @Query('all') all?: string) {
    const rows = await this.prisma.serviceCatalog.findMany({
      where: { condominiumId: ctx.condominiumId, ...(all === 'true' && ctx.isStaff ? {} : { active: true }) },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    const rank = (c: string) => Math.max(0, SERVICE_CATEGORY_KEYS.indexOf(c as ServiceCategoryKey));
    return rows.map(toItem).sort((a, b) => rank(a.category) - rank(b.category));
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post()
  async createItem(@Ctx() ctx: RequestContext, @Body() dto: ItemDto) {
    const s = await this.prisma.serviceCatalog.create({ data: { ...dto, condominiumId: ctx.condominiumId } });
    await this.audit.log(ctx, 'SERVICE_CREATED', 'ServiceCatalog', s.id, { name: s.name });
    return toItem(s);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch(':id')
  async updateItem(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: ItemPatchDto) {
    const s = await this.prisma.serviceCatalog.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!s) throw new NotFoundException();
    const u = await this.prisma.serviceCatalog.update({ where: { id }, data: dto });
    await this.audit.log(ctx, 'SERVICE_UPDATED', 'ServiceCatalog', id);
    return toItem(u);
  }

  @Get('requests')
  async requests(@Ctx() ctx: RequestContext, @Query('mine') mine?: string, @Query('status') status?: ServiceRequestStatus) {
    const onlyMine = mine === 'true' || !ctx.isStaff;
    const rows = await this.prisma.serviceRequest.findMany({
      where: { condominiumId: ctx.condominiumId, ...(onlyMine ? { unitId: { in: ctx.unitIds } } : {}), ...(status ? { status } : {}) },
      include: reqInclude,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map(toRequest);
  }

  @Post('requests')
  async request(@Ctx() ctx: RequestContext, @Body() dto: RequestDto) {
    const unitId = ctx.resolveUnit(dto.unitId);
    const s = await this.prisma.serviceCatalog.findFirst({ where: { id: dto.serviceId, condominiumId: ctx.condominiumId, active: true } });
    if (!s) throw new NotFoundException('Servicio no disponible');
    const today = todayLaPaz();
    const urgent = isUrgentCategory(s.category);
    if (!urgent) {
      if (!dto.date || !dto.time) throw new BadRequestException('Elegí fecha y hora.');
      if (dto.date < today) throw new BadRequestException('Elegí una fecha desde hoy.');
    }
    const date = urgent ? today : dto.date!;
    const time = urgent ? URGENT_TIME : dto.time!;
    const r = await this.prisma.serviceRequest.create({
      data: { condominiumId: ctx.condominiumId, serviceId: s.id, unitId, userId: ctx.userId, date, time, notes: dto.notes, priceCents: s.priceCents, urgent },
      include: reqInclude,
    });
    await this.audit.log(ctx, urgent ? 'SERVICE_URGENT' : 'SERVICE_REQUESTED', 'ServiceRequest', r.id, { service: s.name });
    const out = toRequest(r);
    await this.notifications.toRoles(ctx.condominiumId, urgent ? ['ADMINISTRADOR', 'ORG_ADMIN'] : ['ADMINISTRADOR'], {
      title: urgent ? '¡Asistencia inmediata!' : 'Pedido de servicio',
      body: urgent ? `${s.name} · ${r.unit.code} · lo antes posible${dto.notes ? ' · ' + dto.notes : ''}` : `${s.name} · ${r.unit.code} · ${date} ${time}`,
      data: { screen: 'services', requestId: r.id, urgent },
    });
    if (urgent) this.realtime.toCondominium(ctx.condominiumId, RealtimeEvent.SERVICE_URGENT, out);
    return out;
  }

  /** La administración (en nombre del proveedor) confirma o cancela el pedido. */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('requests/:id')
  async setStatus(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: ReqStatusDto) {
    const r = await this.prisma.serviceRequest.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: reqInclude });
    if (!r) throw new NotFoundException();
    if (r.status !== 'SOLICITADO') throw new BadRequestException('El pedido ya fue procesado');
    const u = await this.prisma.serviceRequest.update({ where: { id }, data: { status: dto.status }, include: reqInclude });
    await this.notifications.toUsers([r.userId], {
      condominiumId: ctx.condominiumId,
      title: dto.status === 'CONFIRMADO' ? 'Servicio confirmado' : 'Servicio cancelado',
      body: dto.status === 'CONFIRMADO' ? `${r.service.provider} confirmó: ${r.date} a las ${r.time}.` : `${r.service.name} del ${r.date} no se podrá realizar.`,
      data: { screen: 'services', requestId: id },
    });
    await this.audit.log(ctx, `SERVICE_${dto.status}`, 'ServiceRequest', id);
    return toRequest(u);
  }

  /** «¿Qué tal el servicio?»: el residente confirma el servicio, lo califica y el importe va a su cuenta. */
  @Post('requests/:id/rate')
  @HttpCode(200)
  async rate(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: RateDto) {
    const r = await this.prisma.serviceRequest.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: reqInclude });
    if (!r) throw new NotFoundException();
    ctx.assertUnitAccess(r.unitId);
    if (r.status !== 'CONFIRMADO') throw new BadRequestException('Sólo se califica un servicio confirmado');
    const u = await this.prisma.serviceRequest.update({ where: { id }, data: { status: 'COMPLETADO', rating: dto.rating }, include: reqInclude });
    if (r.priceCents > 0) {
      await this.finance.createCharge(
        ctx.condominiumId,
        { unitId: r.unitId, type: 'SERVICIO', period: `SRV-${r.id}`, description: r.service.name, amountCents: r.priceCents, dueDate: new Date() },
        { condominiumId: ctx.condominiumId, userId: ctx.userId },
      );
    }
    await this.audit.log(ctx, 'SERVICE_RATED', 'ServiceRequest', id, { rating: dto.rating });
    return toRequest(u);
  }
}

// ---------------------------------------------------------------- Seguridad: cámaras e incidentes

/**
 * Cámaras de áreas comunes. Proveedor **simulado** (prototipo `CAMS` + `camScene`): en producción el video llega
 * cifrado desde el grabador (NVR) del condominio; aquí sólo se listan y se registra cada visualización.
 */
export interface CameraProvider {
  list(condominiumId: string): Camera[];
}
export class SimulatedCameraProvider implements CameraProvider {
  list(): Camera[] {
    return [
      { key: 'porteria', name: 'Portería principal', zone: 'Ingreso vehicular y peatonal', live: true },
      { key: 'piscina', name: 'Piscina', zone: 'Área social', live: true },
      { key: 'parqueo', name: 'Parqueo y carga EV', zone: 'Estacionamiento común', live: true },
      { key: 'juegos', name: 'Área de juegos', zone: 'Parque central', live: true },
      { key: 'peatonal', name: 'Sendero norte', zone: 'Ingreso peatonal', live: true },
    ];
  }
}

const INCIDENT_TYPES = ['Persona sospechosa', 'Auto mal estacionado', 'Daño en área común', 'Ruido', 'Otro'];
const incInclude = { unit: { select: { code: true } }, reportedBy: { select: { fullName: true } } } satisfies Prisma.SecurityIncidentInclude;

class IncidentDto {
  @IsIn(INCIDENT_TYPES) type: string;
  @IsOptional() @IsString() @MaxLength(500) detail?: string;
  @IsOptional() @IsString() @MaxLength(20) cameraKey?: string;
}

@ApiTags('security')
@ApiBearerAuth()
@RequireModule('ACCESS')
@Controller('security')
export class SecurityController {
  private readonly cameras: CameraProvider = new SimulatedCameraProvider();
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  private toIncident(i: Prisma.SecurityIncidentGetPayload<{ include: typeof incInclude }>, condominiumId: string): SecurityIncident {
    return {
      id: i.id,
      type: i.type,
      detail: i.detail,
      cameraKey: i.cameraKey,
      cameraName: this.cameras.list(condominiumId).find((c) => c.key === i.cameraKey)?.name ?? null,
      unitCode: i.unit?.code ?? null,
      reportedByName: i.reportedBy.fullName,
      status: i.status,
      createdAt: i.createdAt.toISOString(),
      attendedAt: i.attendedAt?.toISOString() ?? null,
    };
  }

  @Get('cameras')
  listCameras(@Ctx() ctx: RequestContext) {
    return this.cameras.list(ctx.condominiumId);
  }

  /** Cada visualización queda registrada (texto del prototipo). */
  @Post('cameras/:key/view')
  @HttpCode(200)
  async view(@Ctx() ctx: RequestContext, @Param('key') key: string) {
    if (!this.cameras.list(ctx.condominiumId).some((c) => c.key === key)) throw new NotFoundException();
    await this.audit.log(ctx, 'CAMERA_VIEWED', 'Camera', key);
    return { ok: true as const };
  }

  @Get('incidents')
  async incidents(@Ctx() ctx: RequestContext, @Query('status') status?: 'ABIERTO' | 'ATENDIDO') {
    const all = ctx.isStaff || ctx.isGuard;
    const rows = await this.prisma.securityIncident.findMany({
      where: { condominiumId: ctx.condominiumId, ...(all ? {} : { reportedById: ctx.userId }), ...(status ? { status } : {}) },
      include: incInclude,
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return rows.map((i) => this.toIncident(i, ctx.condominiumId));
  }

  /** «Reportar a seguridad»: llega a portería (GUARDIA) y a la administración. */
  @Post('incidents')
  async report(@Ctx() ctx: RequestContext, @Body() dto: IncidentDto) {
    if (dto.cameraKey && !this.cameras.list(ctx.condominiumId).some((c) => c.key === dto.cameraKey)) throw new BadRequestException('Cámara desconocida');
    const unitId = ctx.unitIds[0] ?? null;
    const i = await this.prisma.securityIncident.create({
      data: { condominiumId: ctx.condominiumId, unitId, reportedById: ctx.userId, type: dto.type, detail: dto.detail?.trim() || null, cameraKey: dto.cameraKey },
      include: incInclude,
    });
    const out = this.toIncident(i, ctx.condominiumId);
    await this.notifications.toRoles(ctx.condominiumId, ['GUARDIA', 'ADMINISTRADOR'], {
      title: `Reporte a seguridad: ${dto.type}`,
      body: `${out.unitCode ? 'Casa ' + out.unitCode : out.reportedByName}${out.cameraName ? ' · cámara ' + out.cameraName : ''}${out.detail ? ' · ' + out.detail : ''}`,
      data: { screen: 'security', incidentId: i.id },
    });
    await this.audit.log(ctx, 'INCIDENT_REPORTED', 'SecurityIncident', i.id, { type: dto.type, camera: dto.cameraKey });
    return out;
  }

  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  @Post('incidents/:id/attend')
  @HttpCode(200)
  async attend(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const i = await this.prisma.securityIncident.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!i) throw new NotFoundException();
    const u = await this.prisma.securityIncident.update({ where: { id }, data: { status: 'ATENDIDO', attendedAt: new Date() }, include: incInclude });
    await this.notifications.toUsers([i.reportedById], {
      category: 'seguridad',
      condominiumId: ctx.condominiumId,
      title: 'Portería atendió tu reporte',
      body: i.type,
      data: { screen: 'security', incidentId: id },
    });
    await this.audit.log(ctx, 'INCIDENT_ATTENDED', 'SecurityIncident', id);
    return this.toIncident(u, ctx.condominiumId);
  }
}

@Module({ imports: [FinanceModule], controllers: [AgendaController, NotificationPrefsController, ServicesController, SecurityController] })
export class CommunityModule {}
