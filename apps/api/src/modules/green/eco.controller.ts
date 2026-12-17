import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EcoCategory, Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsIn, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import type { EcoAction, EcoChallenge, EcoLog, EcoSummary, EcoTotals } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { signedFileUrl } from '../files/file-sign';
import { NotificationsService } from '../notifications/notifications.service';
import { canEdit, challengeProgress, checkLogDate, ECO_DEFAULT_ACTIONS, EV_ACTION_KEY, impact, weekStreak } from './eco';

const TZ = 'America/La_Paz';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UNITS = ['kg', 'kWh', 'equipo', 'litros', 'acción', 'día', 'km'];

const logInclude = { action: true, unit: { select: { code: true } }, user: { select: { fullName: true } } } satisfies Prisma.EcoActionLogInclude;
type LogRow = Prisma.EcoActionLogGetPayload<{ include: typeof logInclude }>;

const toAction = (a: Prisma.EcoActionGetPayload<object>): EcoAction => ({
  id: a.id,
  category: a.category,
  key: a.key,
  label: a.label,
  unit: a.unit,
  co2eKgPerUnit: a.co2eKgPerUnit,
  waterLPerUnit: a.waterLPerUnit,
  energyWhPerUnit: a.energyWhPerUnit,
  pointsPerUnit: a.pointsPerUnit,
  maxPerDay: a.maxPerDay,
  requiresProof: a.requiresProof,
  active: a.active,
  sortOrder: a.sortOrder,
});

const totals = (rows: { co2eKg: number; waterL: number; energyWh: number; points: number }[]): EcoTotals => ({
  points: rows.reduce((a, r) => a + r.points, 0),
  co2eKg: Math.round(rows.reduce((a, r) => a + r.co2eKg, 0) * 10) / 10,
  waterL: rows.reduce((a, r) => a + r.waterL, 0),
  energyWh: rows.reduce((a, r) => a + r.energyWh, 0),
  actions: rows.length,
});

export class EcoLogDto {
  @IsString() actionId: string;
  @Type(() => Number) @IsNumber() @Min(0.01) @Max(100_000) quantity: number;
  @Matches(DATE) date: string;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
  @IsOptional() @IsString() photoFileId?: string;
}
export class EcoLogPatchDto {
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.01) @Max(100_000) quantity?: number;
  @IsOptional() @Matches(DATE) date?: string;
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}
export class EcoActionDto {
  @IsEnum(EcoCategory) category: EcoCategory;
  @Matches(/^[a-z0-9_]{2,40}$/) key: string;
  @IsString() @MinLength(3) @MaxLength(80) label: string;
  @IsIn(UNITS) unit: string;
  @Type(() => Number) @IsNumber() @Min(0) @Max(10_000) co2eKgPerUnit: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1_000_000) waterLPerUnit?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000_000) energyWhPerUnit?: number;
  @Type(() => Number) @IsNumber() @Min(0) @Max(1000) pointsPerUnit: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.01) maxPerDay?: number | null;
  @IsOptional() @IsBoolean() requiresProof?: boolean;
  @IsOptional() @Type(() => Number) @IsNumber() sortOrder?: number;
}
export class EcoActionPatchDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(80) label?: string;
  @IsOptional() @IsIn(UNITS) unit?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000) co2eKgPerUnit?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1_000_000) waterLPerUnit?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(10_000_000) energyWhPerUnit?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0) @Max(1000) pointsPerUnit?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.01) maxPerDay?: number | null;
  @IsOptional() @IsBoolean() requiresProof?: boolean;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsOptional() @Type(() => Number) @IsNumber() sortOrder?: number;
}
export class ReviewDto {
  @IsIn(['VALIDADO', 'RECHAZADO']) status: 'VALIDADO' | 'RECHAZADO';
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}
export class ChallengeDto {
  @IsString() @MinLength(4) @MaxLength(100) title: string;
  @IsOptional() @IsString() actionId?: string;
  @IsOptional() @IsEnum(EcoCategory) category?: EcoCategory;
  @Type(() => Number) @IsNumber() @Min(1) @Max(1_000_000) target: number;
  @Matches(DATE) startDate: string;
  @Matches(DATE) endDate: string;
}
export class ChallengePatchDto {
  @IsOptional() @IsString() @MinLength(4) @MaxLength(100) title?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(1_000_000) target?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}
class RankingDto {
  @IsBoolean() optIn: boolean;
}

/** Lógica compartida con SMART CHARGE (movilidad automática). */
@Injectable()
export class EcoService {
  constructor(private readonly prisma: PrismaService) {}

  /** Crea el catálogo de ejemplo la primera vez que un condominio usa EcoResidente. */
  async ensureCatalog(condominiumId: string) {
    if (await this.prisma.ecoAction.count({ where: { condominiumId } })) return;
    await this.prisma.ecoAction.createMany({
      data: ECO_DEFAULT_ACTIONS.map((a, i) => ({ ...a, condominiumId, sortOrder: i })),
      skipDuplicates: true,
    });
  }

  /**
   * Al terminar una carga en SMART CHARGE se registra sola la movilidad eléctrica (kWh × km por kWh).
   * Nunca rompe el cierre de la sesión: cualquier error se ignora.
   */
  async fromChargeSession(sessionId: string) {
    try {
      const s = await this.prisma.chargeSession.findUnique({ where: { id: sessionId }, include: { condominium: { select: { ecoKmPerKwh: true } } } });
      if (!s || s.status !== 'COMPLETED' || !s.unitId || !s.userId || s.energyWh <= 0) return null;
      await this.ensureCatalog(s.condominiumId);
      const a = await this.prisma.ecoAction.findUnique({ where: { condominiumId_key: { condominiumId: s.condominiumId, key: EV_ACTION_KEY } } });
      if (!a || !a.active) return null;
      const km = Math.round((s.energyWh / 1000) * s.condominium.ecoKmPerKwh * 10) / 10;
      if (km <= 0) return null;
      return await this.prisma.ecoActionLog.upsert({
        where: { chargeSessionId: s.id },
        create: {
          condominiumId: s.condominiumId,
          unitId: s.unitId,
          userId: s.userId,
          actionId: a.id,
          quantity: km,
          date: new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(s.endedAt ?? new Date()),
          note: `Carga SMART CHARGE #${s.transactionId ?? ''}: ${(s.energyWh / 1000).toFixed(1)} kWh`.replace(' #:', ':'),
          source: 'SMART_CHARGE',
          chargeSessionId: s.id,
          ...impact(a, km),
        },
        update: {},
      });
    } catch {
      return null;
    }
  }
}

/** EcoResidente (fase 12): registro de acciones sostenibles por residente, retos y ranking voluntario. */
@ApiTags('verde')
@ApiBearerAuth()
@RequireModule('COMMUNITY')
@Controller('green/eco')
export class EcoController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly eco: EcoService,
    private readonly cfg: ConfigService,
  ) {}

  private toLog(l: LogRow, withUser = false): EcoLog {
    return {
      id: l.id,
      actionId: l.actionId,
      actionLabel: l.action.label,
      category: l.action.category,
      unit: l.action.unit,
      unitCode: l.unit.code,
      ...(withUser ? { userName: l.user.fullName } : {}),
      quantity: l.quantity,
      date: l.date,
      note: l.note,
      photoUrl: l.photoFileId ? signedFileUrl(this.cfg.get<string>('publicUrl') ?? '', this.cfg.get<string>('jwt.accessSecret') ?? '', l.photoFileId) : null,
      status: l.status,
      source: l.source,
      reviewNote: l.reviewNote,
      co2eKg: l.co2eKg,
      waterL: l.waterL,
      energyWh: l.energyWh,
      points: l.points,
      createdAt: l.createdAt.toISOString(),
      editable: l.source === 'MANUAL' && canEdit(l.createdAt),
    };
  }

  // ---------- Catálogo ----------

  @Get('actions')
  async actions(@Ctx() ctx: RequestContext, @Query('all') all?: string) {
    await this.eco.ensureCatalog(ctx.condominiumId);
    const rows = await this.prisma.ecoAction.findMany({
      where: { condominiumId: ctx.condominiumId, ...(all === 'true' && ctx.isStaff ? {} : { active: true }) },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    });
    return rows.map(toAction);
  }

  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @Post('actions')
  async createAction(@Ctx() ctx: RequestContext, @Body() dto: EcoActionDto) {
    if (await this.prisma.ecoAction.count({ where: { condominiumId: ctx.condominiumId, key: dto.key } })) throw new BadRequestException('Ya existe una acción con esa clave');
    const a = await this.prisma.ecoAction.create({ data: { ...dto, condominiumId: ctx.condominiumId } });
    await this.audit.log(ctx, 'ECO_ACTION_CREATED', 'EcoAction', a.id, { label: a.label });
    return toAction(a);
  }

  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @Patch('actions/:id')
  async updateAction(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: EcoActionPatchDto) {
    if (!(await this.prisma.ecoAction.findFirst({ where: { id, condominiumId: ctx.condominiumId } }))) throw new NotFoundException('Acción no encontrada');
    const a = await this.prisma.ecoAction.update({ where: { id }, data: dto });
    await this.audit.log(ctx, 'ECO_ACTION_UPDATED', 'EcoAction', id, { label: a.label, ...dto });
    return toAction(a);
  }

  // ---------- Registros ----------

  @Get('logs')
  async logs(@Ctx() ctx: RequestContext, @Query('month') month?: string, @Query('unitId') unitId?: string, @Query('status') status?: string, @Query('all') all?: string) {
    const staffView = all === 'true' && ctx.isStaff;
    const rows = await this.prisma.ecoActionLog.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(staffView ? (unitId ? { unitId } : {}) : { userId: ctx.userId }),
        ...(month && /^\d{4}-\d{2}$/.test(month) ? { date: { startsWith: month } } : {}),
        ...(status === 'VALIDADO' || status === 'PENDIENTE' || status === 'RECHAZADO' ? { status } : {}),
      },
      include: logInclude,
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      take: staffView ? 2000 : 300,
    });
    return rows.map((l) => this.toLog(l, staffView));
  }

  @Post('logs')
  async log(@Ctx() ctx: RequestContext, @Body() dto: EcoLogDto) {
    const unitId = ctx.resolveUnit();
    const a = await this.prisma.ecoAction.findFirst({ where: { id: dto.actionId, condominiumId: ctx.condominiumId, active: true } });
    if (!a) throw new NotFoundException('Acción no disponible');
    const err = checkLogDate(dto.date, today());
    if (err) throw new BadRequestException(err);
    await this.checkDailyLimit(ctx, a, dto.date, dto.quantity);
    await this.checkPhoto(ctx, dto.photoFileId);
    if (a.requiresProof && !dto.photoFileId) throw new BadRequestException('Esta acción pide una foto de respaldo');
    const l = await this.prisma.$transaction(async (tx) => {
      if (dto.photoFileId) await tx.fileObject.update({ where: { id: dto.photoFileId }, data: { private: true } });
      return tx.ecoActionLog.create({
        data: {
          condominiumId: ctx.condominiumId,
          unitId,
          userId: ctx.userId,
          actionId: a.id,
          quantity: dto.quantity,
          date: dto.date,
          note: dto.note?.trim() || null,
          photoFileId: dto.photoFileId,
          status: a.requiresProof ? 'PENDIENTE' : 'VALIDADO',
          ...impact(a, dto.quantity),
        },
        include: logInclude,
      });
    });
    await this.audit.log(ctx, 'ECO_LOGGED', 'EcoActionLog', l.id, { action: a.label, quantity: dto.quantity, pending: a.requiresProof });
    if (a.requiresProof) {
      await this.notifications.toRoles(ctx.condominiumId, ['ADMINISTRADOR'], {
        title: 'EcoResidente: acción por validar',
        body: `${l.unit.code} · ${a.label} × ${dto.quantity}`,
        data: { screen: 'eco', logId: l.id },
      });
    }
    return this.toLog(l);
  }

  @Patch('logs/:id')
  async updateLog(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: EcoLogPatchDto) {
    const l = await this.mine(ctx, id);
    const date = dto.date ?? l.date;
    const quantity = dto.quantity ?? l.quantity;
    const err = checkLogDate(date, today());
    if (err) throw new BadRequestException(err);
    await this.checkDailyLimit(ctx, l.action, date, quantity, l.id);
    const u = await this.prisma.ecoActionLog.update({
      where: { id },
      data: { quantity, date, note: dto.note !== undefined ? dto.note.trim() || null : undefined, ...impact(l.action, quantity) },
      include: logInclude,
    });
    await this.audit.log(ctx, 'ECO_LOG_UPDATED', 'EcoActionLog', id, { quantity, date });
    return this.toLog(u);
  }

  @HttpCode(204)
  @Delete('logs/:id')
  async deleteLog(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const l = await this.mine(ctx, id);
    await this.prisma.ecoActionLog.delete({ where: { id } });
    await this.audit.log(ctx, 'ECO_LOG_DELETED', 'EcoActionLog', id, { action: l.action.label });
  }

  /** Validación de acciones con respaldo (alto puntaje): PENDIENTE → VALIDADO o RECHAZADO, con aviso. */
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @Post('logs/:id/review')
  @HttpCode(200)
  async review(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: ReviewDto) {
    const l = await this.prisma.ecoActionLog.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: logInclude });
    if (!l) throw new NotFoundException('Registro no encontrado');
    if (l.status !== 'PENDIENTE') throw new BadRequestException('Este registro ya fue revisado');
    const u = await this.prisma.ecoActionLog.update({ where: { id }, data: { status: dto.status, reviewNote: dto.note?.trim() || null }, include: logInclude });
    await this.audit.log(ctx, dto.status === 'VALIDADO' ? 'ECO_LOG_VALIDATED' : 'ECO_LOG_REJECTED', 'EcoActionLog', id, { action: l.action.label });
    await this.notifications.toUsers([l.userId], {
      condominiumId: ctx.condominiumId,
      title: dto.status === 'VALIDADO' ? '¡Acción validada!' : 'Acción no validada',
      body: dto.status === 'VALIDADO' ? `${l.action.label}: +${l.points} puntos en EcoResidente.` : `${l.action.label}${dto.note ? ': ' + dto.note : '. Revisá la foto y volvé a registrarla.'}`,
      data: { screen: 'eco', logId: id },
    });
    return this.toLog(u, true);
  }

  // ---------- Resumen, retos y ranking ----------

  @Get('summary')
  async summary(@Ctx() ctx: RequestContext): Promise<EcoSummary> {
    await this.eco.ensureCatalog(ctx.condominiumId);
    const t = today();
    const year = t.slice(0, 4);
    const [mine, yearRows, challenges, unit] = await Promise.all([
      this.prisma.ecoActionLog.findMany({ where: { condominiumId: ctx.condominiumId, userId: ctx.userId }, include: { action: { select: { category: true } } } }),
      this.prisma.ecoActionLog.findMany({
        where: { condominiumId: ctx.condominiumId, status: 'VALIDADO', date: { startsWith: year } },
        select: { co2eKg: true, waterL: true, energyWh: true, points: true, userId: true, unitId: true, actionId: true, quantity: true, date: true, action: { select: { category: true } }, unit: { select: { code: true, ecoRankingOptIn: true } } },
      }),
      this.prisma.ecoChallenge.findMany({ where: { condominiumId: ctx.condominiumId, active: true, endDate: { gte: t } }, include: { action: true }, orderBy: { endDate: 'asc' } }),
      ctx.unitIds[0] ? this.prisma.unit.findUnique({ where: { id: ctx.unitIds[0] }, select: { ecoRankingOptIn: true } }) : null,
    ]);
    const ok = mine.filter((l) => l.status === 'VALIDADO');
    const byMonth = new Map<string, { co2eKg: number; points: number }>();
    for (const l of ok) {
      const m = byMonth.get(l.date.slice(0, 7)) ?? { co2eKg: 0, points: 0 };
      m.co2eKg += l.co2eKg;
      m.points += l.points;
      byMonth.set(l.date.slice(0, 7), m);
    }
    const byCat = new Map<EcoCategory, { co2eKg: number; points: number }>();
    for (const l of ok) {
      const c = byCat.get(l.action.category) ?? { co2eKg: 0, points: 0 };
      c.co2eKg += l.co2eKg;
      c.points += l.points;
      byCat.set(l.action.category, c);
    }
    const flat = yearRows.map((r) => ({ actionId: r.actionId, category: r.action.category, quantity: r.quantity, date: r.date }));
    const rank = new Map<string, { unitCode: string; points: number; mine: boolean }>();
    for (const r of yearRows) {
      if (!r.unit.ecoRankingOptIn) continue;
      const x = rank.get(r.unitId) ?? { unitCode: r.unit.code, points: 0, mine: ctx.unitIds.includes(r.unitId) };
      x.points += r.points;
      rank.set(r.unitId, x);
    }
    return {
      mine: { ...totals(ok), streakWeeks: weekStreak(ok.map((l) => l.date), t), pending: mine.filter((l) => l.status === 'PENDIENTE').length },
      byMonth: [...byMonth.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([month, v]) => ({ month, co2eKg: Math.round(v.co2eKg * 10) / 10, points: v.points })),
      byCategory: [...byCat.entries()].map(([category, v]) => ({ category, co2eKg: Math.round(v.co2eKg * 10) / 10, points: v.points })),
      condominium: { ...totals(yearRows), year: Number(year), participants: new Set(yearRows.map((r) => r.userId)).size },
      challenges: challenges.map((c) => this.toChallenge(c, flat)),
      ranking: [...rank.values()].sort((a, b) => b.points - a.points).slice(0, 10),
      rankingOptIn: !!unit?.ecoRankingOptIn,
    };
  }

  /** La unidad decide si aparece en el ranking (por defecto no; si no, no figura). */
  @Put('ranking')
  async ranking(@Ctx() ctx: RequestContext, @Body() dto: RankingDto) {
    const unitId = ctx.resolveUnit();
    await this.prisma.unit.update({ where: { id: unitId }, data: { ecoRankingOptIn: dto.optIn } });
    await this.audit.log(ctx, 'ECO_RANKING_OPT', 'Unit', unitId, { optIn: dto.optIn });
    return { rankingOptIn: dto.optIn };
  }

  @Get('challenges')
  async challenges(@Ctx() ctx: RequestContext) {
    const [rows, logs] = await Promise.all([
      this.prisma.ecoChallenge.findMany({ where: { condominiumId: ctx.condominiumId }, include: { action: true }, orderBy: { endDate: 'desc' } }),
      this.prisma.ecoActionLog.findMany({ where: { condominiumId: ctx.condominiumId, status: 'VALIDADO' }, select: { actionId: true, quantity: true, date: true, action: { select: { category: true } } } }),
    ]);
    const flat = logs.map((r) => ({ actionId: r.actionId, category: r.action.category, quantity: r.quantity, date: r.date }));
    return rows.map((c) => this.toChallenge(c, flat));
  }

  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @Post('challenges')
  async createChallenge(@Ctx() ctx: RequestContext, @Body() dto: ChallengeDto) {
    if (dto.endDate < dto.startDate) throw new BadRequestException('La fecha de cierre es antes del inicio');
    if (!dto.actionId && !dto.category) throw new BadRequestException('Elegí una acción o una categoría');
    if (dto.actionId && !(await this.prisma.ecoAction.findFirst({ where: { id: dto.actionId, condominiumId: ctx.condominiumId } }))) throw new BadRequestException('Acción no encontrada');
    const c = await this.prisma.ecoChallenge.create({
      data: { condominiumId: ctx.condominiumId, title: dto.title.trim(), actionId: dto.actionId ?? null, category: dto.actionId ? null : dto.category, target: dto.target, startDate: dto.startDate, endDate: dto.endDate },
      include: { action: true },
    });
    await this.audit.log(ctx, 'ECO_CHALLENGE_CREATED', 'EcoChallenge', c.id, { title: c.title });
    return this.toChallenge(c, []);
  }

  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @Patch('challenges/:id')
  async updateChallenge(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: ChallengePatchDto) {
    if (!(await this.prisma.ecoChallenge.findFirst({ where: { id, condominiumId: ctx.condominiumId } }))) throw new NotFoundException('Reto no encontrado');
    const c = await this.prisma.ecoChallenge.update({ where: { id }, data: dto, include: { action: true } });
    await this.audit.log(ctx, 'ECO_CHALLENGE_UPDATED', 'EcoChallenge', id, { title: c.title, ...dto });
    return this.toChallenge(c, []);
  }

  // ---------- Ayudas ----------

  private toChallenge(c: Prisma.EcoChallengeGetPayload<{ include: { action: true } }>, logs: { actionId: string; category: string; quantity: number; date: string }[]): EcoChallenge {
    return {
      id: c.id,
      title: c.title,
      actionId: c.actionId,
      category: c.category,
      unit: c.action?.unit ?? 'acciones',
      target: c.target,
      startDate: c.startDate,
      endDate: c.endDate,
      active: c.active,
      ...challengeProgress(c, logs),
    };
  }

  /** Registro propio, manual y dentro de las 48 h. */
  private async mine(ctx: RequestContext, id: string) {
    const l = await this.prisma.ecoActionLog.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: logInclude });
    if (!l) throw new NotFoundException('Registro no encontrado');
    if (l.userId !== ctx.userId) throw new ForbiddenException('Sólo podés cambiar tus registros');
    if (l.source !== 'MANUAL') throw new BadRequestException('Las cargas de SMART CHARGE se registran solas');
    if (!canEdit(l.createdAt)) throw new BadRequestException('Pasaron más de 48 h: ya no se puede cambiar');
    return l;
  }

  private async checkDailyLimit(ctx: RequestContext, a: { id: string; maxPerDay: number | null; unit: string }, date: string, quantity: number, exceptId?: string) {
    if (a.maxPerDay == null) return;
    const agg = await this.prisma.ecoActionLog.aggregate({
      where: { userId: ctx.userId, actionId: a.id, date, ...(exceptId ? { id: { not: exceptId } } : {}) },
      _sum: { quantity: true },
    });
    if ((agg._sum.quantity ?? 0) + quantity > a.maxPerDay) throw new BadRequestException(`El tope de esta acción es ${a.maxPerDay} ${a.unit} por día`);
  }

  private async checkPhoto(ctx: RequestContext, fileId?: string) {
    if (!fileId) return;
    const f = await this.prisma.fileObject.findFirst({ where: { id: fileId, condominiumId: ctx.condominiumId } });
    if (!f || f.uploadedById !== ctx.userId) throw new ForbiddenException('La foto no es tuya o no es de este condominio');
    if (!f.mimeType.startsWith('image/')) throw new BadRequestException('La foto tiene que ser una imagen');
  }
}
