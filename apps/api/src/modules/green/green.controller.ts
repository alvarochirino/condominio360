import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, Patch, Post, Put } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { KidsContentKind, Prisma, TreeCareKind, TreeStage } from '@prisma/client';
import { Type } from 'class-transformer';
import { Equals, IsBoolean, IsHexColor, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import type {
  GreenSummary,
  KidProfile,
  KidsContentRow,
  KidsHome,
  KidsMode,
  PointsResult,
  PrincipleAnswerResult,
  QuizAnswerResult,
  TreeAdminRow,
  TreeCard,
  TreeDetail,
  TreeSpecies,
} from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { signedFileUrl } from '../files/file-sign';
import {
  type CanalData,
  checkPrincipio,
  DEFAULT_PRINCIPLES,
  GUARDIAN_BADGE,
  parseVideoUrl,
  PRINCIPLE_POINTS,
  type PrincipioData,
  STATION_BONUS,
  videoThumb,
} from './kids-principles';
import { NotificationsService } from '../notifications/notifications.service';
import { EcoController, EcoService } from './eco.controller';

const TZ = 'America/La_Paz';
const dayLaPaz = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d);
/** Los árboles jóvenes se cuentan a 5 kg/año (prototipo `treeTotal`). */
const YOUNG_KG = 5;
export const KIDS_CONSENT_TEXT =
  'Soy el adulto responsable de este velatacú y autorizo que use el Rincón de los velatacuses y Verde Toborochi con mi perfil familiar.';

// ---------------------------------------------------------------- Puntos de guardián

@Injectable()
export class GuardianPoints {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async consentedKids(ctx: RequestContext) {
    return this.prisma.kidProfile.findMany({
      where: { userId: ctx.userId, condominiumId: ctx.condominiumId, revokedAt: null },
      orderBy: { createdAt: 'asc' },
    });
  }

  /** El contenido infantil requiere al menos un velatacú registrado con consentimiento del adulto. */
  async assertConsent(ctx: RequestContext) {
    if ((await this.consentedKids(ctx)).length === 0)
      throw new ForbiddenException('Registrá a tus velatacuses con tu consentimiento pa’ entrar al rincón');
  }

  progress(ctx: RequestContext) {
    return this.prisma.kidsProgress.upsert({
      where: { userId_condominiumId: { userId: ctx.userId, condominiumId: ctx.condominiumId } },
      create: { userId: ctx.userId, condominiumId: ctx.condominiumId, badges: ['Vecino nuevo'] },
      update: {},
    });
  }

  /** Suma puntos y entrega las insignias alcanzadas (prototipo `addPts`). */
  async award(ctx: RequestContext, points: number, why: string, extraBadge?: string): Promise<PointsResult> {
    const cur = await this.progress(ctx);
    const total = cur.points + points;
    const catalog = await this.prisma.badge.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: { minPoints: 'asc' } });
    const newBadges = catalog.filter((b) => total >= b.minPoints && !cur.badges.includes(b.name)).map((b) => b.name);
    if (extraBadge && !cur.badges.includes(extraBadge) && !newBadges.includes(extraBadge)) newBadges.push(extraBadge);
    await this.prisma.kidsProgress.update({
      where: { userId_condominiumId: { userId: ctx.userId, condominiumId: ctx.condominiumId } },
      data: { points: total, badges: [...cur.badges, ...newBadges] },
    });
    for (const b of newBadges)
      await this.notifications.toUsers([ctx.userId], {
        condominiumId: ctx.condominiumId,
        title: 'Nueva insignia',
        body: `¡Ganaste la insignia “${b}”! Qué lindo, pues.`,
        data: { screen: 'velatacuses' },
      });
    return { points: total, added: points, why, newBadges };
  }
}

// ---------------------------------------------------------------- Verde Toborochi

const treeInclude = {
  species: true,
  adoptions: { where: { endedAt: null }, include: { kid: true } },
  logs: { orderBy: { at: 'desc' } },
} satisfies Prisma.TreeInclude;
type TreeRow = Prisma.TreeGetPayload<{ include: typeof treeInclude }>;

const toSpecies = (s: { id: string; key: string; name: string; scientific: string; kgPerYear: number; color: string }): TreeSpecies => ({
  id: s.id,
  key: s.key,
  name: s.name,
  scientific: s.scientific,
  kgPerYear: s.kgPerYear,
  color: s.color,
});

function toCard(t: TreeRow, userId: string): TreeCard {
  const a = t.adoptions[0];
  const h = t.logs.find((l) => l.kind === 'MEDIR' && l.heightCm != null);
  return {
    id: t.id,
    code: t.code ?? '',
    speciesKey: t.species.key,
    speciesName: t.species.name,
    scientific: t.species.scientific,
    area: t.area,
    planted: t.planted,
    heightM: h ? h.heightCm! / 100 : null,
    lastWateredAt: t.lastWateredAt?.toISOString() ?? null,
    kidName: a?.kid.name ?? null,
    nickname: a?.nickname ?? null,
    mine: !!a && a.userId === userId,
  };
}

function toDetail(t: TreeRow, userId: string): TreeDetail {
  return {
    ...toCard(t, userId),
    heights: t.logs
      .filter((l) => l.kind === 'MEDIR' && l.heightCm != null)
      .slice(0, 6)
      .reverse()
      .map((l) => ({ at: l.at.toISOString(), m: l.heightCm! / 100 })),
    log: t.logs.filter((l) => l.inLog).map((l) => ({ id: l.id, text: l.text, points: l.points, at: l.at.toISOString() })),
    photoUrl: t.photoUrl,
  };
}

const toAdminRow = (t: TreeRow): TreeAdminRow => ({
  id: t.id,
  stage: t.stage,
  code: t.code,
  speciesId: t.speciesId,
  speciesName: t.species.name,
  area: t.area,
  count: t.count,
  planted: t.planted,
  active: t.active,
  kidName: t.adoptions[0]?.kid.name ?? null,
});

class AdoptDto {
  @IsString() kidId: string;
  @IsOptional() @IsString() @MaxLength(40) nickname?: string;
}
class CareDto {
  @IsIn(['REGAR', 'HOJAS', 'PLAGAS']) kind: 'REGAR' | 'HOJAS' | 'PLAGAS';
}
class MeasureDto {
  @Type(() => Number) @IsNumber() @Min(0.1) @Max(19.99) heightM: number;
}
class PhotoDto {
  @IsString() @Matches(/^https?:\/\//) @MaxLength(500) photoUrl: string;
}
class SpeciesDto {
  @Matches(/^[a-z]{3,20}$/) key: string;
  @IsString() @MinLength(2) @MaxLength(60) name: string;
  @IsString() @MaxLength(80) scientific: string;
  @Type(() => Number) @IsNumber() @Min(0) @Max(500) kgPerYear: number;
  @IsHexColor() color: string;
}
class TreeDto {
  @IsIn(Object.values(TreeStage)) stage: TreeStage;
  @IsOptional() @Matches(/^[A-Z]-\d{3}$/) code?: string;
  @IsString() speciesId: string;
  @IsString() @MinLength(2) @MaxLength(60) area: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5000) count?: number;
  @IsOptional() @Matches(/^\d{4}-\d{2}$/) planted?: string;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(0.1) @Max(19.99) heightM?: number;
}
class TreePatchDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(60) area?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(5000) count?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

const CARE: Record<CareDto['kind'], [string, number]> = {
  REGAR: ['Regó con 10 litros', 10],
  HOJAS: ['Puso hojarasca al pie', 15],
  PLAGAS: ['Revisó las hojas', 5],
};

@ApiTags('verde')
@ApiBearerAuth()
@RequireModule('COMMUNITY')
@Controller('green')
export class GreenController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly points: GuardianPoints,
  ) {}

  @Get()
  async summary(@Ctx() ctx: RequestContext): Promise<GreenSummary> {
    const [species, trees, site] = await Promise.all([
      this.prisma.carbonFactor.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: { kgPerYear: 'asc' } }),
      this.prisma.tree.findMany({ where: { condominiumId: ctx.condominiumId, active: true }, include: treeInclude, orderBy: { code: 'asc' } }),
      this.prisma.energySite.findUnique({ where: { condominiumId: ctx.condominiumId }, select: { emissionFactor: true } }),
    ]);
    const ef = site?.emissionFactor ?? 0.45;
    const adults = trees.filter((t) => t.stage === 'ADULTO');
    const young = trees.filter((t) => t.stage === 'JOVEN');
    const byArea = new Map<string, number>();
    for (const t of adults) byArea.set(t.area, (byArea.get(t.area) ?? 0) + t.count * t.species.kgPerYear);
    const capture = [...byArea.values()].reduce((a, b) => a + b, 0) + young.length * YOUNG_KG;

    // Solar evitado: energía FV registrada por el EMS en los meses completos del año (hora de La Paz).
    const now = new Date();
    const year = Number(dayLaPaz(now).slice(0, 4));
    const month = Number(dayLaPaz(now).slice(5, 7));
    const rows = await this.prisma.$queryRaw<{ m: number; wh: number }[]>`
      SELECT EXTRACT(MONTH FROM ("at" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ})::int AS m,
             (SUM("pvW"::bigint * "intervalMin") / 60)::float8 AS wh
      FROM "EnergyReading"
      WHERE "condominiumId" = ${ctx.condominiumId}
        AND EXTRACT(YEAR FROM ("at" AT TIME ZONE 'UTC') AT TIME ZONE ${TZ}) = ${year}
      GROUP BY 1`;
    const whByMonth = new Map(rows.map((r) => [Number(r.m), Number(r.wh)]));
    // EcoResidente (fase 12): aporte del año, aparte de árboles y solar.
    const eco = await this.prisma.ecoActionLog.findMany({
      where: { condominiumId: ctx.condominiumId, status: 'VALIDADO', date: { startsWith: String(year) } },
      select: { co2eKg: true, userId: true },
    });
    const monthly = Array.from({ length: month - 1 }, (_, i) => ({
      month: i + 1,
      treesKg: Math.round(capture / 12),
      solarKg: Math.round(((whByMonth.get(i + 1) ?? 0) / 1000) * ef),
    }));
    return {
      captureKgYear: Math.round(capture),
      treeCount: adults.reduce((a, t) => a + t.count, 0),
      speciesCount: new Set(adults.map((t) => t.speciesId)).size,
      solarAvoidedKg: monthly.reduce((a, m) => a + m.solarKg, 0),
      ecoKgYear: Math.round(eco.reduce((a, l) => a + l.co2eKg, 0) * 10) / 10,
      ecoParticipants: new Set(eco.map((l) => l.userId)).size,
      emissionFactor: ef,
      year,
      byArea: [...byArea.entries()].map(([area, kg]) => ({ area, kg: Math.round(kg) })),
      monthly,
      species: species.map(toSpecies),
      trees: young.map((t) => toCard(t, ctx.userId)),
    };
  }

  private async findTree(ctx: RequestContext, id: string) {
    const t = await this.prisma.tree.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: treeInclude });
    if (!t) throw new NotFoundException('Árbol no encontrado');
    return t;
  }

  /** Sólo la familia guardiana registra cuidados. */
  private async findMine(ctx: RequestContext, id: string) {
    const t = await this.findTree(ctx, id);
    const a = t.adoptions[0];
    if (!a || a.userId !== ctx.userId || a.kid.revokedAt) throw new ForbiddenException('Sólo la familia guardiana registra cuidados de este árbol');
    return t;
  }

  @Get('trees/:id')
  async tree(@Ctx() ctx: RequestContext, @Param('id') id: string): Promise<TreeDetail> {
    return toDetail(await this.findTree(ctx, id), ctx.userId);
  }

  @Post('trees/:id/adopt')
  async adopt(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: AdoptDto) {
    const t = await this.findTree(ctx, id);
    if (t.stage !== 'JOVEN' || !t.active) throw new BadRequestException('Este árbol no se puede adoptar');
    if (t.adoptions.length) throw new BadRequestException('Este árbol ya tiene guardián');
    const kid = await this.prisma.kidProfile.findFirst({ where: { id: dto.kidId, userId: ctx.userId, condominiumId: ctx.condominiumId, revokedAt: null } });
    if (!kid) throw new ForbiddenException('El velatacú tiene que estar registrado con tu consentimiento');
    const nick = dto.nickname?.trim() || null;
    const text = `${kid.name} lo adoptó${nick ? ` y lo llamó “${nick}”` : ''}`;
    await this.prisma.$transaction(async (tx) => {
      await tx.treeAdoption.create({ data: { treeId: id, userId: ctx.userId, kidId: kid.id, nickname: nick } });
      await tx.treeCareLog.create({ data: { treeId: id, userId: ctx.userId, kind: 'ADOPCION', text, points: 25 } });
      // Recordatorio de riego en dos días a las 17:00 (prototipo `adopt`).
      const day = dayLaPaz(new Date(Date.now() + 2 * 86_400_000));
      const ev = await tx.communityEvent.create({
        data: {
          condominiumId: ctx.condominiumId,
          kind: 'VERDE',
          title: `Regar el ${t.species.name.toLowerCase()} de ${kid.name}`,
          place: `${t.area} · ${t.code}`,
          startsAt: new Date(`${day}T17:00:00-04:00`),
          timeLabel: '17:00',
        },
      });
      await tx.eventAttendance.create({ data: { eventId: ev.id, userId: ctx.userId } });
    });
    await this.audit.log(ctx, 'TREE_ADOPTED', 'Tree', id, { kid: kid.name });
    const award = await this.points.award(ctx, 25, 'adopción');
    return { ...toDetail(await this.findTree(ctx, id), ctx.userId), award };
  }

  @Post('trees/:id/care')
  async care(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: CareDto) {
    const t = await this.findMine(ctx, id);
    const [text, pts] = CARE[dto.kind];
    if (dto.kind === 'REGAR' && t.lastWateredAt && dayLaPaz(t.lastWateredAt) === dayLaPaz(new Date()))
      throw new BadRequestException('Ya lo regaron hoy. ¡No lo ahoguemos!');
    await this.prisma.$transaction([
      this.prisma.treeCareLog.create({ data: { treeId: id, userId: ctx.userId, kind: dto.kind as TreeCareKind, text, points: pts } }),
      ...(dto.kind === 'REGAR' ? [this.prisma.tree.update({ where: { id }, data: { lastWateredAt: new Date() } })] : []),
    ]);
    await this.audit.log(ctx, 'TREE_CARE', 'Tree', id, { kind: dto.kind });
    const award = await this.points.award(ctx, pts, text.toLowerCase());
    return { ...toDetail(await this.findTree(ctx, id), ctx.userId), award };
  }

  @Post('trees/:id/measure')
  async measure(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: MeasureDto) {
    await this.findMine(ctx, id);
    const cm = Math.round(dto.heightM * 100);
    const m = (cm / 100).toFixed(2).replace('.', ',');
    await this.prisma.treeCareLog.create({ data: { treeId: id, userId: ctx.userId, kind: 'MEDIR', text: `Midió ${m} m`, points: 20, heightCm: cm } });
    await this.audit.log(ctx, 'TREE_MEASURED', 'Tree', id, { heightCm: cm });
    const award = await this.points.award(ctx, 20, 'medición');
    return { ...toDetail(await this.findTree(ctx, id), ctx.userId), award };
  }

  @Post('trees/:id/photo')
  async photo(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: PhotoDto) {
    await this.findMine(ctx, id);
    await this.prisma.$transaction([
      this.prisma.tree.update({ where: { id }, data: { photoUrl: dto.photoUrl } }),
      this.prisma.treeCareLog.create({ data: { treeId: id, userId: ctx.userId, kind: 'FOTO', text: 'Le sacó una foto', points: 10 } }),
    ]);
    await this.audit.log(ctx, 'TREE_PHOTO', 'Tree', id);
    const award = await this.points.award(ctx, 10, 'foto del árbol');
    return { ...toDetail(await this.findTree(ctx, id), ctx.userId), award };
  }

  // ---- Administración: especies (factores de captura) y árboles

  @Get('species')
  async species(@Ctx() ctx: RequestContext): Promise<TreeSpecies[]> {
    const s = await this.prisma.carbonFactor.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: { name: 'asc' } });
    return s.map(toSpecies);
  }

  @Put('species')
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  async saveSpecies(@Ctx() ctx: RequestContext, @Body() dto: SpeciesDto): Promise<TreeSpecies> {
    const s = await this.prisma.carbonFactor.upsert({
      where: { condominiumId_key: { condominiumId: ctx.condominiumId, key: dto.key } },
      create: { condominiumId: ctx.condominiumId, ...dto },
      update: { name: dto.name, scientific: dto.scientific, kgPerYear: dto.kgPerYear, color: dto.color },
    });
    await this.audit.log(ctx, 'CARBON_FACTOR_SAVED', 'CarbonFactor', s.id, { key: s.key, kgPerYear: s.kgPerYear });
    return toSpecies(s);
  }

  @Get('admin/trees')
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  async adminTrees(@Ctx() ctx: RequestContext): Promise<TreeAdminRow[]> {
    const t = await this.prisma.tree.findMany({ where: { condominiumId: ctx.condominiumId }, include: treeInclude, orderBy: [{ stage: 'desc' }, { code: 'asc' }, { area: 'asc' }] });
    return t.map(toAdminRow);
  }

  @Post('admin/trees')
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  async createTree(@Ctx() ctx: RequestContext, @Body() dto: TreeDto): Promise<TreeAdminRow> {
    const sp = await this.prisma.carbonFactor.findFirst({ where: { id: dto.speciesId, condominiumId: ctx.condominiumId } });
    if (!sp) throw new BadRequestException('Especie inválida');
    if (dto.stage === 'JOVEN' && !dto.code) throw new BadRequestException('El árbol joven necesita un código (ej. A-070)');
    if (dto.code && (await this.prisma.tree.findFirst({ where: { condominiumId: ctx.condominiumId, code: dto.code } })))
      throw new BadRequestException('Ya existe un árbol con ese código');
    const t = await this.prisma.tree.create({
      data: {
        condominiumId: ctx.condominiumId,
        speciesId: sp.id,
        stage: dto.stage,
        code: dto.stage === 'JOVEN' ? dto.code : null,
        area: dto.area,
        count: dto.stage === 'JOVEN' ? 1 : (dto.count ?? 1),
        planted: dto.planted ?? null,
        ...(dto.stage === 'JOVEN' && dto.heightM
          ? { logs: { create: { kind: 'MEDIR', text: 'Altura inicial', heightCm: Math.round(dto.heightM * 100), inLog: false } } }
          : {}),
      },
      include: treeInclude,
    });
    await this.audit.log(ctx, 'TREE_CREATED', 'Tree', t.id, { stage: t.stage, code: t.code, area: t.area, count: t.count });
    return toAdminRow(t);
  }

  @Patch('admin/trees/:id')
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  async updateTree(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: TreePatchDto): Promise<TreeAdminRow> {
    const t = await this.findTree(ctx, id);
    const u = await this.prisma.tree.update({
      where: { id },
      data: { area: dto.area, active: dto.active, ...(t.stage === 'ADULTO' && dto.count ? { count: dto.count } : {}) },
      include: treeInclude,
    });
    await this.audit.log(ctx, 'TREE_UPDATED', 'Tree', id, { ...dto });
    return toAdminRow(u);
  }
}

// ---------------------------------------------------------------- Rincón de los velatacuses

const toKid = (k: { id: string; name: string; age: number; consentAt: Date }): KidProfile => ({ id: k.id, name: k.name, age: k.age, consentAt: k.consentAt.toISOString() });

class KidDto {
  @IsString() @MinLength(2) @MaxLength(40) name: string;
  @Type(() => Number) @IsInt() @Min(6) @Max(17) age: number;
  @Equals(true, { message: 'Hace falta el consentimiento del adulto responsable' }) consent: boolean;
}
class ModeDto {
  @IsIn(['changuito', 'joven']) mode: KidsMode;
}
class AnswerDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(5) option: number;
}
class PrincipleAnswerDto {
  @Type(() => Number) @IsInt() @Min(0) @Max(4) situacion: number;
  @Type(() => Number) @IsInt() @Min(0) @Max(3) option: number;
}
class AwardDto {
  @IsIn(['video', 'waste', 'mem']) reason: 'video' | 'waste' | 'mem';
  @IsOptional() @IsString() @MaxLength(60) ref?: string;
}
class ContentDto {
  @IsIn(Object.values(KidsContentKind)) kind: KidsContentKind;
  @IsOptional() @IsIn(['changuito', 'joven']) audience?: KidsMode | null;
  @IsString() @MinLength(3) @MaxLength(160) title: string;
  @IsObject() data: Record<string, unknown>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) position?: number;
}
class ContentPatchDto {
  @IsOptional() @IsIn(['changuito', 'joven']) audience?: KidsMode | null;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(160) title?: string;
  @IsOptional() @IsObject() data?: Record<string, unknown>;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) position?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

/** Puntos fijos del prototipo; el cliente no elige cuánto suma. */
const AWARD: Record<AwardDto['reason'], [number, string]> = {
  video: [30, 'video completo'],
  waste: [5, 'basura bien separada'],
  mem: [5, 'pareja encontrada'],
};

/** Valida la forma de `data` según el tipo (lo que la app necesita para mostrarlo). */
export function checkContent(kind: KidsContentKind, audience: string | null | undefined, data: Record<string, unknown>) {
  const str = (v: unknown) => typeof v === 'string' && v.trim().length > 0;
  // Normas y estaciones de principios son para ambas edades.
  if (kind !== 'NORMA' && kind !== 'PRINCIPIO' && !audience) throw new BadRequestException('Elegí la edad: velatacusitos o grandes');
  if (kind === 'PRINCIPIO') checkPrincipio(data);
  if (kind === 'CANAL') {
    if (!['youtube', 'vimeo', 'archivo'].includes(String(data.provider))) throw new BadRequestException('Video inválido');
    if (data.provider === 'archivo' ? !str(data.fileId) : !str(data.videoId)) throw new BadRequestException('Video inválido');
    const d = data.duracionSeg;
    if (typeof d !== 'number' || !Number.isInteger(d) || d < 10 || d > 3600) throw new BadRequestException('Indicá la duración en segundos (10 a 3600)');
  }
  if (kind === 'VIDEO') {
    const sc = data.scenes;
    if (!Array.isArray(sc) || sc.length < 1 || sc.length > 10 || !sc.every((s) => Array.isArray(s) && s.length === 2 && str(s[0]) && str(s[1])))
      throw new BadRequestException('El video necesita de 1 a 10 escenas [escena, texto]');
    if (!str(data.min)) throw new BadRequestException('Indicá la duración del video (ej. 1 min)');
  }
  if (kind === 'QUIZ') {
    const o = data.options;
    if (!Array.isArray(o) || o.length < 2 || o.length > 4 || !o.every(str)) throw new BadRequestException('La pregunta necesita de 2 a 4 opciones');
    if (typeof data.answer !== 'number' || data.answer < 0 || data.answer >= o.length) throw new BadRequestException('Respuesta correcta inválida');
    if (!str(data.explain)) throw new BadRequestException('Agregá la explicación de la respuesta');
  }
  if (kind === 'NORMA' && !str(data.scene)) throw new BadRequestException('Elegí la escena de la norma');
}

const toContent = (c: { id: string; kind: KidsContentKind; audience: string | null; title: string; data: Prisma.JsonValue; position: number; active: boolean }): KidsContentRow => ({
  id: c.id,
  kind: c.kind,
  audience: c.audience as KidsMode | null,
  title: c.title,
  data: (c.data ?? {}) as Record<string, unknown>,
  position: c.position,
  active: c.active,
});

@ApiTags('velatacuses')
@ApiBearerAuth()
@RequireModule('COMMUNITY')
@Controller('kids')
export class KidsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly points: GuardianPoints,
    private readonly cfg: ConfigService,
  ) {}

  /** Crea las 7 estaciones de ejemplo la primera vez (los condominios existentes no tienen seed nuevo). */
  private async ensurePrinciples(condominiumId: string) {
    if (await this.prisma.kidsContent.count({ where: { condominiumId, kind: 'PRINCIPIO' } })) return;
    await this.prisma.kidsContent.createMany({
      data: DEFAULT_PRINCIPLES.map((p, i) => ({ condominiumId, kind: 'PRINCIPIO' as const, audience: null, title: p.title, data: p.data as unknown as Prisma.InputJsonValue, position: i })),
    });
  }

  private fileUrl(id: string) {
    return signedFileUrl(this.cfg.get<string>('publicUrl') ?? '', this.cfg.get<string>('jwt.accessSecret') ?? '', id);
  }

  /**
   * Normaliza el video del canal: el panel manda la URL (YouTube/Vimeo) o un MP4 propio del condominio;
   * la API guarda sólo el proveedor y el id, así la app nunca abre otra cosa.
   */
  private async canalData(ctx: RequestContext, raw: Record<string, unknown>): Promise<CanalData> {
    const duracionSeg = Number(raw.duracionSeg);
    let out: CanalData;
    if (typeof raw.fileId === 'string' && raw.fileId) {
      const f = await this.prisma.fileObject.findFirst({ where: { id: raw.fileId, condominiumId: ctx.condominiumId } });
      if (!f || f.mimeType !== 'video/mp4') throw new BadRequestException('Subí un video MP4 del condominio');
      out = { provider: 'archivo', fileId: f.id, duracionSeg };
    } else if (typeof raw.url === 'string') {
      out = { ...parseVideoUrl(raw.url), duracionSeg };
    } else if (raw.provider === 'youtube' || raw.provider === 'vimeo') {
      out = { ...parseVideoUrl(raw.provider === 'youtube' ? `https://youtu.be/${String(raw.videoId)}` : `https://vimeo.com/${String(raw.videoId)}`), duracionSeg };
    } else throw new BadRequestException('Pegá el enlace del video o subí un MP4');
    if (typeof raw.miniaturaFileId === 'string' && raw.miniaturaFileId) {
      const m = await this.prisma.fileObject.findFirst({ where: { id: raw.miniaturaFileId, condominiumId: ctx.condominiumId } });
      if (!m || !m.mimeType.startsWith('image/')) throw new BadRequestException('Miniatura inválida');
      out.miniaturaFileId = m.id;
    }
    return out;
  }

  @Get('profiles')
  async profiles(@Ctx() ctx: RequestContext): Promise<KidProfile[]> {
    return (await this.points.consentedKids(ctx)).map(toKid);
  }

  @Post('profiles')
  async addProfile(@Ctx() ctx: RequestContext, @Body() dto: KidDto): Promise<KidProfile> {
    const k = await this.prisma.kidProfile.create({
      data: { condominiumId: ctx.condominiumId, userId: ctx.userId, name: dto.name.trim(), age: dto.age, consentAt: new Date(), consentText: KIDS_CONSENT_TEXT },
    });
    await this.audit.log(ctx, 'KID_CONSENT_GIVEN', 'KidProfile', k.id, { name: k.name, age: k.age, consentText: KIDS_CONSENT_TEXT });
    return toKid(k);
  }

  @Delete('profiles/:id')
  @HttpCode(204)
  async revokeProfile(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const k = await this.prisma.kidProfile.findFirst({ where: { id, userId: ctx.userId, condominiumId: ctx.condominiumId, revokedAt: null } });
    if (!k) throw new NotFoundException('Velatacú no encontrado');
    await this.prisma.$transaction([
      this.prisma.kidProfile.update({ where: { id }, data: { revokedAt: new Date() } }),
      this.prisma.treeAdoption.updateMany({ where: { kidId: id, endedAt: null }, data: { endedAt: new Date() } }),
    ]);
    await this.audit.log(ctx, 'KID_CONSENT_REVOKED', 'KidProfile', id);
  }

  @Get()
  async home(@Ctx() ctx: RequestContext): Promise<KidsHome> {
    await this.points.assertConsent(ctx);
    await this.ensurePrinciples(ctx.condominiumId);
    const [p, kids, content, badges, answers] = await Promise.all([
      this.points.progress(ctx),
      this.points.consentedKids(ctx),
      this.prisma.kidsContent.findMany({ where: { condominiumId: ctx.condominiumId, active: true }, orderBy: [{ position: 'asc' }, { createdAt: 'asc' }] }),
      this.prisma.badge.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: { minPoints: 'asc' } }),
      this.prisma.kidsPrincipleAnswer.findMany({ where: { userId: ctx.userId, condominiumId: ctx.condominiumId }, select: { contentId: true, idx: true } }),
    ]);
    const d = (c: (typeof content)[number]) => (c.data ?? {}) as Record<string, any>;
    return {
      points: p.points,
      mode: p.mode as KidsMode,
      badges: p.badges,
      badgeCatalog: badges.map((b) => ({ name: b.name, minPoints: b.minPoints })),
      kids: kids.map(toKid),
      videos: content
        .filter((c) => c.kind === 'VIDEO')
        .map((c) => ({ id: c.id, audience: c.audience as KidsMode, title: c.title, min: String(d(c).min ?? ''), scenes: (d(c).scenes ?? []) as [string, string][] })),
      // La respuesta correcta no viaja a la app: se valida en el servidor.
      quiz: content.filter((c) => c.kind === 'QUIZ').map((c) => ({ id: c.id, audience: c.audience as KidsMode, question: c.title, options: (d(c).options ?? []) as string[] })),
      rules: content.filter((c) => c.kind === 'NORMA').map((c) => ({ id: c.id, title: c.title, scene: String(d(c).scene ?? '') })),
      // Igual que el quiz: la opción correcta y la explicación se piden al responder.
      principles: content
        .filter((c) => c.kind === 'PRINCIPIO')
        .map((c) => {
          const x = d(c) as PrincipioData;
          return {
            id: c.id,
            title: c.title,
            icon: x.icon,
            color: x.color,
            intro: x.intro,
            situaciones: x.situaciones.map((s) => ({ texto: s.texto, escena: s.escena ?? null, opciones: s.opciones })),
            done: answers.filter((a) => a.contentId === c.id).map((a) => a.idx).sort(),
          };
        }),
      channel: content
        .filter((c) => c.kind === 'CANAL')
        .map((c) => {
          const x = d(c) as CanalData;
          return {
            id: c.id,
            audience: c.audience as KidsMode,
            title: c.title,
            provider: x.provider,
            videoId: x.videoId ?? null,
            fileUrl: x.provider === 'archivo' && x.fileId ? this.fileUrl(x.fileId) : null,
            thumbUrl: x.miniaturaFileId ? this.fileUrl(x.miniaturaFileId) : videoThumb(x),
            durationSec: x.duracionSeg,
          };
        }),
    };
  }

  @Put('mode')
  async setMode(@Ctx() ctx: RequestContext, @Body() dto: ModeDto) {
    await this.points.assertConsent(ctx);
    await this.points.progress(ctx);
    await this.prisma.kidsProgress.update({ where: { userId_condominiumId: { userId: ctx.userId, condominiumId: ctx.condominiumId } }, data: { mode: dto.mode } });
    return { mode: dto.mode };
  }

  @Post('quiz/:id/answer')
  async answer(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: AnswerDto): Promise<QuizAnswerResult> {
    await this.points.assertConsent(ctx);
    const q = await this.prisma.kidsContent.findFirst({ where: { id, condominiumId: ctx.condominiumId, kind: 'QUIZ', active: true } });
    if (!q) throw new NotFoundException('Pregunta no encontrada');
    const data = q.data as { answer: number; explain: string };
    const correct = dto.option === data.answer;
    const res = correct
      ? await this.points.award(ctx, 10, 'respuesta correcta')
      : { points: (await this.points.progress(ctx)).points, added: 0, why: '', newBadges: [] };
    return { ...res, correct, answer: data.answer, explain: data.explain };
  }

  /** Responde una situación de «Guardianes del monte». Los puntos no se repiten por la misma situación. */
  @Post('principios/:id/answer')
  @HttpCode(200)
  async answerPrinciple(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: PrincipleAnswerDto): Promise<PrincipleAnswerResult> {
    await this.points.assertConsent(ctx);
    const c = await this.prisma.kidsContent.findFirst({ where: { id, condominiumId: ctx.condominiumId, kind: 'PRINCIPIO', active: true } });
    if (!c) throw new NotFoundException('Estación no encontrada');
    const data = c.data as unknown as PrincipioData;
    const s = data.situaciones[dto.situacion];
    if (!s) throw new BadRequestException('Situación inválida');
    if (dto.option >= s.opciones.length) throw new BadRequestException('Opción inválida');
    const correct = dto.option === s.correcta;
    const base = { correct, answer: s.correcta, explica: s.explica };
    const none = async () => ({ ...base, points: (await this.points.progress(ctx)).points, added: 0, why: '', newBadges: [], completed: false });
    if (!correct) return none();
    // createMany + skipDuplicates evita sumar dos veces aunque lleguen dos toques seguidos.
    const ins = await this.prisma.kidsPrincipleAnswer.createMany({
      data: [{ userId: ctx.userId, contentId: c.id, idx: dto.situacion, condominiumId: ctx.condominiumId }],
      skipDuplicates: true,
    });
    if (!ins.count) return none();
    const doneHere = await this.prisma.kidsPrincipleAnswer.count({ where: { userId: ctx.userId, contentId: c.id } });
    const completed = doneHere >= data.situaciones.length;
    let badge: string | undefined;
    if (completed) {
      const stations = await this.prisma.kidsContent.findMany({ where: { condominiumId: ctx.condominiumId, kind: 'PRINCIPIO', active: true }, select: { id: true, data: true } });
      const counts = await this.prisma.kidsPrincipleAnswer.groupBy({ by: ['contentId'], where: { userId: ctx.userId, condominiumId: ctx.condominiumId }, _count: true });
      const all = stations.every((st) => (counts.find((k) => k.contentId === st.id)?._count ?? 0) >= (st.data as unknown as PrincipioData).situaciones.length);
      if (all) badge = GUARDIAN_BADGE;
    }
    const r = await this.points.award(ctx, PRINCIPLE_POINTS + (completed ? STATION_BONUS : 0), completed ? 'estación completa' : 'respuesta correcta', badge);
    return { ...base, ...r, completed };
  }

  @Post('award')
  async award(@Ctx() ctx: RequestContext, @Body() dto: AwardDto): Promise<PointsResult> {
    await this.points.assertConsent(ctx);
    if (dto.reason === 'video') {
      const v = await this.prisma.kidsContent.findFirst({ where: { id: dto.ref ?? '', condominiumId: ctx.condominiumId, kind: 'VIDEO', active: true } });
      if (!v) throw new NotFoundException('Video no encontrado');
    }
    const [pts, why] = AWARD[dto.reason];
    return this.points.award(ctx, pts, why);
  }

  // ---- Administración del contenido

  @Get('content')
  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  async content(@Ctx() ctx: RequestContext): Promise<KidsContentRow[]> {
    await this.ensurePrinciples(ctx.condominiumId);
    const c = await this.prisma.kidsContent.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: [{ kind: 'asc' }, { position: 'asc' }, { createdAt: 'asc' }] });
    return c.map(toContent);
  }

  @Post('content')
  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  async createContent(@Ctx() ctx: RequestContext, @Body() dto: ContentDto): Promise<KidsContentRow> {
    if (dto.kind === 'CANAL') dto.data = { ...(await this.canalData(ctx, dto.data)) };
    if (dto.kind === 'PRINCIPIO') dto.audience = null;
    checkContent(dto.kind, dto.audience, dto.data);
    const c = await this.prisma.kidsContent.create({
      data: { condominiumId: ctx.condominiumId, kind: dto.kind, audience: dto.audience ?? null, title: dto.title, data: dto.data as Prisma.InputJsonValue, position: dto.position ?? 0 },
    });
    await this.audit.log(ctx, 'KIDS_CONTENT_CREATED', 'KidsContent', c.id, { kind: c.kind, title: c.title });
    return toContent(c);
  }

  @Patch('content/:id')
  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  async updateContent(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: ContentPatchDto): Promise<KidsContentRow> {
    const c = await this.prisma.kidsContent.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!c) throw new NotFoundException('Contenido no encontrado');
    const audience = c.kind === 'PRINCIPIO' ? null : dto.audience !== undefined ? dto.audience : c.audience;
    if (c.kind === 'CANAL' && dto.data) dto.data = { ...(await this.canalData(ctx, dto.data)) };
    if (dto.data || dto.audience !== undefined) checkContent(c.kind, audience, dto.data ?? (c.data as Record<string, unknown>));
    const u = await this.prisma.kidsContent.update({
      where: { id },
      data: { audience, title: dto.title, position: dto.position, active: dto.active, ...(dto.data ? { data: dto.data as Prisma.InputJsonValue } : {}) },
    });
    await this.audit.log(ctx, 'KIDS_CONTENT_UPDATED', 'KidsContent', id, { active: u.active });
    return toContent(u);
  }
}

@Module({ controllers: [GreenController, KidsController, EcoController], providers: [GuardianPoints, EcoService], exports: [EcoService] })
export class GreenModule {}
