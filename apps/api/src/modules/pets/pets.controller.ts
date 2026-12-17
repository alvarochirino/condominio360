/**
 * Mascotas (fase 14, extensión aprobada — ADR 0004): dominio del dueño portado de KuraVet 0.3.0.
 * Residente: sus mascotas, carnet de vacunas, tratamientos con dosis, servicios, consejos y veterinarias.
 * Portería: ficha básica con foto (sin salud). Administración: catálogo, reservas, consejos, veterinarias y normas.
 */
import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Logger, Module, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PetBilling, PetBookingStatus, PetServiceKind, PetServicePeriod, PetSex, PetSpecies, PetTipKind, Prisma } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import {
  RealtimeEvent,
  type Pet as PetDto,
  type PetAdminRow,
  type PetBasic,
  type PetBooking as PetBookingDto,
  type PetCard,
  type PetServiceItem as PetServiceDto,
  type PetsHome,
  type PetTip as PetTipDto,
  type PetTodayDose,
  type PetTreatment as PetTreatmentDto,
  type PetVaccination as PetVaccinationDto,
  type VetContact as VetDto,
} from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { signedFileUrl } from '../files/file-sign';
import { FinanceModule } from '../finance/finance.module';
import { FinanceService } from '../finance/finance.service';
import { NotificationsService } from '../notifications/notifications.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  ageMonths,
  bookingPrice,
  canMarkDose,
  canTransition,
  DEFAULT_SERVICES,
  DEFAULT_TIPS,
  DEFAULT_VETS,
  doseSchedule,
  lpDate,
  lpInstant,
  nightsBetween,
  residentCanCancel,
  tipApplies,
  vaccineStatus,
  addDays,
} from './pets';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const trimOrNull = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || null : value);

// ---------------------------------------------------------------- DTOs

class PetDtoIn {
  @IsOptional() @IsString() unitId?: string;
  @IsString() @MinLength(1) @MaxLength(40) name: string;
  @IsIn(Object.values(PetSpecies)) species: PetSpecies;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(60) breed?: string | null;
  @IsOptional() @IsIn([...Object.values(PetSex), null]) sex?: PetSex | null;
  @IsOptional() @IsBoolean() sterilized?: boolean | null;
  @IsOptional() @Transform(trimOrNull) @Matches(DATE, { message: 'Fecha de nacimiento AAAA-MM-DD' }) birthDate?: string | null;
  @IsOptional() @Transform(trimOrNull) @Matches(/^\d{9,15}$/, { message: 'El microchip tiene de 9 a 15 dígitos' }) microchip?: string | null;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(200) allergies?: string | null;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(60) color?: string | null;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(40) municipalRegistry?: string | null;
  @IsOptional() @IsString() photoFileId?: string | null;
}
class PetPatchDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(40) name?: string;
  @IsOptional() @IsIn(Object.values(PetSpecies)) species?: PetSpecies;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(60) breed?: string | null;
  @IsOptional() @IsIn([...Object.values(PetSex), null]) sex?: PetSex | null;
  @IsOptional() @IsBoolean() sterilized?: boolean | null;
  @IsOptional() @Transform(trimOrNull) @Matches(DATE) birthDate?: string | null;
  @IsOptional() @Transform(trimOrNull) @Matches(/^\d{9,15}$/, { message: 'El microchip tiene de 9 a 15 dígitos' }) microchip?: string | null;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(200) allergies?: string | null;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(60) color?: string | null;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(40) municipalRegistry?: string | null;
  @IsOptional() @IsBoolean() active?: boolean;
}
class PhotoDto {
  @IsString() fileId: string;
}
class VaccinationDto {
  @IsString() @MinLength(2) @MaxLength(80) vaccine: string;
  @Matches(DATE) appliedAt: string;
  @IsOptional() @Transform(trimOrNull) @Matches(DATE) nextAt?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(60) remindDaysBefore?: number;
  @IsOptional() @Transform(trimOrNull) @IsString() @MaxLength(80) vetName?: string | null;
  @IsOptional() @IsString() proofFileId?: string;
}
class TreatmentDto {
  @IsString() @MinLength(2) @MaxLength(80) name: string;
  @IsString() @MinLength(1) @MaxLength(60) dose: string;
  @Type(() => Number) @IsInt() @Min(4) @Max(168) everyHours: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(90) days: number;
  @Matches(DATE) startDate: string;
  @Matches(TIME) startTime: string;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
}
class BookingDto {
  @IsString() petId: string;
  @IsString() itemId: string;
  @Matches(DATE) date: string;
  @IsOptional() @Matches(TIME) time?: string;
  @IsOptional() @Matches(DATE) endDate?: string;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
  @IsIn(Object.values(PetBilling)) billing: PetBilling;
}
class BookingPatchDto {
  @IsOptional() @IsIn(Object.values(PetBookingStatus)) status?: PetBookingStatus;
  @IsOptional() @IsString() @MaxLength(80) assignedTo?: string;
  @IsOptional() @IsString() @MaxLength(500) report?: string;
}
class RateDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(5) rating: number;
}
class ReadDto {
  @IsOptional() @IsBoolean() helpful?: boolean;
}
class ServiceDto {
  @IsIn(Object.values(PetServiceKind)) kind: PetServiceKind;
  @IsString() @MinLength(3) @MaxLength(80) name: string;
  @IsString() @MinLength(2) @MaxLength(80) provider: string;
  @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000) priceCents: number;
  @IsIn(Object.values(PetServicePeriod)) period: PetServicePeriod;
  @IsOptional() @IsString() @MaxLength(300) description?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
class ServicePatchDto {
  @IsOptional() @IsIn(Object.values(PetServiceKind)) kind?: PetServiceKind;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) provider?: string;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(10_000_000) priceCents?: number;
  @IsOptional() @IsIn(Object.values(PetServicePeriod)) period?: PetServicePeriod;
  @IsOptional() @IsString() @MaxLength(300) description?: string | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}
class TipDto {
  @IsIn(Object.values(PetTipKind)) kind: PetTipKind;
  @IsOptional() @IsIn([...Object.values(PetSpecies), null]) species?: PetSpecies | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(400) minMonths?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(400) maxMonths?: number | null;
  @IsString() @MinLength(3) @MaxLength(100) title: string;
  @IsString() @MinLength(10) @MaxLength(800) body: string;
}
class TipPatchDto {
  @IsOptional() @IsIn(Object.values(PetTipKind)) kind?: PetTipKind;
  @IsOptional() @IsIn([...Object.values(PetSpecies), null]) species?: PetSpecies | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(400) minMonths?: number | null;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(400) maxMonths?: number | null;
  @IsOptional() @IsString() @MinLength(3) @MaxLength(100) title?: string;
  @IsOptional() @IsString() @MinLength(10) @MaxLength(800) body?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}
class VetDtoIn {
  @IsString() @MinLength(3) @MaxLength(80) name: string;
  @Matches(/^\+?\d{6,15}$/, { message: 'Teléfono inválido' }) phone: string;
  @IsOptional() @IsString() @MaxLength(120) address?: string | null;
  @IsBoolean() is24h: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
class VetPatchDto {
  @IsOptional() @IsString() @MinLength(3) @MaxLength(80) name?: string;
  @IsOptional() @Matches(/^\+?\d{6,15}$/, { message: 'Teléfono inválido' }) phone?: string;
  @IsOptional() @IsString() @MaxLength(120) address?: string | null;
  @IsOptional() @IsBoolean() is24h?: boolean;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) sortOrder?: number;
}
class RulesDto {
  @IsArray() @ArrayMaxSize(20) @IsString({ each: true }) @MaxLength(200, { each: true }) rules: string[];
}

// ---------------------------------------------------------------- Mapeos

const petInclude = { unit: { select: { code: true } }, owner: { select: { fullName: true } } } satisfies Prisma.PetInclude;
type PetRow = Prisma.PetGetPayload<{ include: typeof petInclude }>;
const bookingInclude = { pet: { select: { name: true } }, item: true } satisfies Prisma.PetBookingInclude;
type BookingRow = Prisma.PetBookingGetPayload<{ include: typeof bookingInclude }>;

const toService = (s: { id: string; kind: PetServiceKind; name: string; provider: string; priceCents: number; period: PetServicePeriod; description: string | null; active: boolean; sortOrder: number }): PetServiceDto => ({
  id: s.id,
  kind: s.kind,
  name: s.name,
  provider: s.provider,
  priceCents: s.priceCents,
  period: s.period,
  description: s.description,
  active: s.active,
  sortOrder: s.sortOrder,
});
const toVet = (v: { id: string; name: string; phone: string; address: string | null; is24h: boolean; sortOrder: number }): VetDto => ({ id: v.id, name: v.name, phone: v.phone, address: v.address, is24h: v.is24h, sortOrder: v.sortOrder });

@Injectable()
export class PetsService {
  private readonly log = new Logger('Mascotas');
  constructor(
    private readonly prisma: PrismaService,
    private readonly cfg: ConfigService,
    private readonly notifications: NotificationsService,
  ) {}

  fileUrl(id: string | null | undefined) {
    return id ? signedFileUrl(this.cfg.get<string>('publicUrl') ?? '', this.cfg.get<string>('jwt.accessSecret') ?? '', id) : null;
  }

  toBasic(p: PetRow): PetBasic {
    return { id: p.id, unitId: p.unitId, unitCode: p.unit.code, name: p.name, species: p.species, breed: p.breed, color: p.color, photoUrl: this.fileUrl(p.photoFileId) };
  }

  toPet(p: PetRow): PetDto {
    return {
      ...this.toBasic(p),
      sex: p.sex,
      sterilized: p.sterilized,
      birthDate: p.birthDate,
      microchip: p.microchip,
      allergies: p.allergies,
      municipalRegistry: p.municipalRegistry,
      active: p.active,
      ownerName: p.owner.fullName,
    };
  }

  toBooking(b: BookingRow, paid: boolean | null = null): PetBookingDto {
    return {
      id: b.id,
      petId: b.petId,
      petName: b.pet.name,
      unitId: b.unitId,
      unitCode: '',
      itemId: b.itemId,
      itemName: b.item.name,
      kind: b.item.kind,
      provider: b.item.provider,
      startAt: b.startAt.toISOString(),
      endAt: b.endAt?.toISOString() ?? null,
      nights: b.nights,
      notes: b.notes,
      priceCents: b.priceCents,
      status: b.status,
      billing: b.billing,
      paid,
      chargeId: b.chargeId,
      assignedTo: b.assignedTo,
      report: b.report,
      rating: b.rating,
      createdAt: b.createdAt.toISOString(),
    };
  }

  /** Reservas con el código de unidad y si su cargo (PAGO_AHORA) ya se pagó. */
  async bookingsOut(rows: BookingRow[]): Promise<PetBookingDto[]> {
    const [units, charges] = await Promise.all([
      this.prisma.unit.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.unitId))] } }, select: { id: true, code: true } }),
      this.prisma.charge.findMany({ where: { id: { in: rows.map((r) => r.chargeId).filter((x): x is string => !!x) } }, select: { id: true, status: true } }),
    ]);
    return rows.map((r) => {
      const c = r.chargeId ? charges.find((x) => x.id === r.chargeId) : undefined;
      return { ...this.toBooking(r, r.billing === 'PAGO_AHORA' ? c?.status === 'PAID' : null), unitCode: units.find((u) => u.id === r.unitId)?.code ?? '' };
    });
  }

  /** Catálogo de ejemplo la primera vez (los condominios ya desplegados no reciben seed nuevo). */
  async ensureDefaults(condominiumId: string) {
    if (await this.prisma.petTip.count({ where: { condominiumId } })) return;
    await this.prisma.$transaction([
      this.prisma.petTip.createMany({ data: DEFAULT_TIPS.map((t) => ({ condominiumId, ...t })) }),
      this.prisma.petServiceItem.createMany({ data: DEFAULT_SERVICES.map((s, i) => ({ condominiumId, ...s, sortOrder: i })) }),
      this.prisma.vetContact.createMany({ data: DEFAULT_VETS.map((v, i) => ({ condominiumId, ...v, sortOrder: i })) }),
    ]);
  }

  /** Recordatorio diario de vacunas por vencer (08:00 La Paz). */
  @Cron('0 8 * * *', { timeZone: 'America/La_Paz' })
  async remindVaccines(now = new Date()) {
    const today = lpDate(now);
    const due = await this.prisma.petVaccination.findMany({
      where: { nextAt: { not: null, gte: today, lte: addDays(today, 60) }, OR: [{ remindedAt: null }, { remindedAt: { lt: today } }], pet: { active: true } },
      include: { pet: { select: { name: true, unitId: true, condominiumId: true } } },
    });
    let sent = 0;
    for (const v of due) {
      if (!v.nextAt || v.nextAt > addDays(today, v.remindDaysBefore)) continue;
      // Un aviso por refuerzo: se guarda la fecha y no se repite hasta el día del refuerzo.
      if (v.remindedAt && v.nextAt !== today) continue;
      await this.notifications.toUnit(v.pet.unitId, {
        condominiumId: v.pet.condominiumId,
        title: `Vacuna de ${v.pet.name}`,
        body: v.nextAt === today ? `Hoy le toca el refuerzo de ${v.vaccine}.` : `El refuerzo de ${v.vaccine} vence el ${v.nextAt.split('-').reverse().join('/')}.`,
        data: { screen: 'mascotas', petId: v.petId },
      });
      await this.prisma.petVaccination.update({ where: { id: v.id }, data: { remindedAt: today } });
      sent++;
    }
    if (sent) this.log.log(`${sent} recordatorio(s) de vacunas`);
    return sent;
  }

  /** Cada 15 min: avisa las dosis que tocan en los próximos 15 minutos. */
  @Cron('*/15 * * * *')
  async remindDoses(now = new Date()) {
    const doses = await this.prisma.petDose.findMany({
      where: { takenAt: null, remindedAt: null, dueAt: { gte: new Date(now.getTime() - 5 * 60_000), lte: new Date(now.getTime() + 15 * 60_000) }, treatment: { closedAt: null, pet: { active: true } } },
      include: { treatment: { include: { pet: { select: { name: true, unitId: true, condominiumId: true } } } } },
    });
    for (const d of doses) {
      await this.notifications.toUnit(d.treatment.pet.unitId, {
        condominiumId: d.treatment.pet.condominiumId,
        title: `Dosis de ${d.treatment.pet.name}`,
        body: `${d.treatment.name} · ${d.treatment.dose}. Marcala en la app cuando se la des.`,
        data: { screen: 'mascotas', petId: d.treatment.petId },
      });
      await this.prisma.petDose.update({ where: { id: d.id }, data: { remindedAt: now } });
    }
    return doses.length;
  }
}

@ApiTags('mascotas')
@ApiBearerAuth()
@RequireModule('PETS')
@Controller('pets')
export class PetsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly svc: PetsService,
    private readonly notifications: NotificationsService,
    private readonly realtime: RealtimeGateway,
    private readonly finance: FinanceService,
  ) {}

  /** La ficha de salud la ven sólo la unidad y administración (portería no). */
  private async ownPet(ctx: RequestContext, id: string) {
    const p = await this.prisma.pet.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: petInclude });
    if (!p || !(ctx.unitIds.includes(p.unitId) || ctx.isManager)) throw new NotFoundException('Mascota no encontrada');
    return p;
  }

  /** Foto o comprobante: imagen del condominio subida por quien la usa; queda privada (URL firmada). */
  private async ownImage(ctx: RequestContext, fileId: string, allowPdf = false) {
    const f = await this.prisma.fileObject.findFirst({ where: { id: fileId, condominiumId: ctx.condominiumId } });
    if (!f || (f.uploadedById !== ctx.userId && !ctx.isManager)) throw new BadRequestException('Archivo inválido');
    if (!f.mimeType.startsWith('image/') && !(allowPdf && f.mimeType === 'application/pdf')) throw new BadRequestException('Subí una imagen');
    if (!f.private) await this.prisma.fileObject.update({ where: { id: f.id }, data: { private: true } });
    return f.id;
  }

  private async myPets(ctx: RequestContext) {
    return this.prisma.pet.findMany({ where: { condominiumId: ctx.condominiumId, unitId: { in: ctx.unitIds }, active: true }, include: petInclude, orderBy: { createdAt: 'asc' } });
  }

  // ---------------------------------------------------------------- Residente

  @Get('home')
  async home(@Ctx() ctx: RequestContext): Promise<PetsHome> {
    await this.svc.ensureDefaults(ctx.condominiumId);
    const pets = await this.myPets(ctx);
    const ids = pets.map((p) => p.id);
    const today = lpDate();
    const dayStart = lpInstant(today);
    const dayEnd = lpInstant(addDays(today, 1));
    const [doses, vacs, bookings, vets, condo] = await Promise.all([
      this.prisma.petDose.findMany({
        where: { treatment: { petId: { in: ids }, closedAt: null }, dueAt: { gte: dayStart, lt: dayEnd } },
        include: { treatment: { select: { id: true, name: true, dose: true, petId: true } } },
        orderBy: { dueAt: 'asc' },
      }),
      this.prisma.petVaccination.findMany({ where: { petId: { in: ids } }, select: { petId: true, vaccine: true, nextAt: true, appliedAt: true } }),
      this.prisma.petBooking.findMany({ where: { petId: { in: ids }, status: { in: ['SOLICITADA', 'CONFIRMADA', 'EN_CURSO'] } }, include: bookingInclude, orderBy: { startAt: 'asc' } }),
      this.prisma.vetContact.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: [{ is24h: 'desc' }, { sortOrder: 'asc' }] }),
      this.prisma.condominium.findUniqueOrThrow({ where: { id: ctx.condominiumId }, select: { petRules: true } }),
    ]);
    // Por vacuna, cuenta sólo la aplicación más reciente.
    const latest = new Map<string, string | null>();
    for (const v of [...vacs].sort((a, b) => (a.appliedAt < b.appliedAt ? -1 : 1))) latest.set(`${v.petId}|${v.vaccine.toLowerCase()}`, v.nextAt);
    const vaccinesDue = [...latest.values()].filter((n) => ['vencida', 'por_vencer'].includes(vaccineStatus(n, today))).length;
    const now = new Date();
    return {
      pets: pets.map((p) => this.svc.toPet(p)),
      todayDoses: doses.map(
        (d): PetTodayDose => ({
          id: d.id,
          dueAt: d.dueAt.toISOString(),
          takenAt: d.takenAt?.toISOString() ?? null,
          canMark: !d.takenAt && canMarkDose(d.dueAt, now),
          treatmentId: d.treatment.id,
          treatmentName: d.treatment.name,
          dose: d.treatment.dose,
          petId: d.treatment.petId,
          petName: pets.find((p) => p.id === d.treatment.petId)?.name ?? '',
        }),
      ),
      vaccinesDue,
      bookings: await this.svc.bookingsOut(bookings),
      vets: vets.map(toVet),
      rules: condo.petRules,
    };
  }

  /** Residente: sus mascotas. Administración: las de una unidad (`unitId`). */
  @Get()
  async list(@Ctx() ctx: RequestContext, @Query('unitId') unitId?: string): Promise<PetDto[]> {
    if (unitId && ctx.isManager) {
      const rows = await this.prisma.pet.findMany({ where: { condominiumId: ctx.condominiumId, unitId }, include: petInclude, orderBy: { createdAt: 'asc' } });
      return rows.map((p) => this.svc.toPet(p));
    }
    return (await this.myPets(ctx)).map((p) => this.svc.toPet(p));
  }

  /** Portería: nombre, especie, raza, color y foto de las mascotas activas de una unidad (sin salud). */
  @Get('basic')
  @Roles('GUARDIA', 'ADMINISTRADOR', 'ORG_ADMIN')
  async basic(@Ctx() ctx: RequestContext, @Query('unitId') unitId?: string): Promise<PetBasic[]> {
    if (!unitId) throw new BadRequestException('Indicá la unidad');
    const rows = await this.prisma.pet.findMany({ where: { condominiumId: ctx.condominiumId, unitId, active: true }, include: petInclude, orderBy: { createdAt: 'asc' } });
    return rows.map((p) => this.svc.toBasic(p));
  }

  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: PetDtoIn): Promise<PetDto> {
    const unitId = dto.unitId ?? ctx.unitIds[0];
    if (!unitId || !ctx.unitIds.includes(unitId)) throw new ForbiddenException('Registrá la mascota en tu unidad');
    if (dto.microchip && (await this.prisma.pet.findUnique({ where: { microchip: dto.microchip } }))) throw new ConflictException('Ese microchip ya está registrado');
    const photoFileId = dto.photoFileId ? await this.ownImage(ctx, dto.photoFileId) : null;
    const { unitId: _u, ...rest } = dto;
    const p = await this.prisma.pet.create({
      data: { ...rest, photoFileId, condominiumId: ctx.condominiumId, unitId, ownerUserId: ctx.userId, name: dto.name.trim() },
      include: petInclude,
    });
    await this.audit.log(ctx, 'PET_CREATED', 'Pet', p.id, { name: p.name, species: p.species, unitId });
    return this.svc.toPet(p);
  }

  @Patch(':id')
  async update(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: PetPatchDto): Promise<PetDto> {
    const p = await this.ownPet(ctx, id);
    if (dto.microchip && dto.microchip !== p.microchip && (await this.prisma.pet.findUnique({ where: { microchip: dto.microchip } })))
      throw new ConflictException('Ese microchip ya está registrado');
    const u = await this.prisma.pet.update({ where: { id }, data: { ...dto, name: dto.name?.trim() }, include: petInclude });
    await this.audit.log(ctx, dto.active === false ? 'PET_DEACTIVATED' : 'PET_UPDATED', 'Pet', id, { fields: Object.keys(dto) });
    return this.svc.toPet(u);
  }

  @Post(':id/photo')
  @HttpCode(200)
  async photo(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: PhotoDto): Promise<PetDto> {
    await this.ownPet(ctx, id);
    const fileId = await this.ownImage(ctx, dto.fileId);
    const u = await this.prisma.pet.update({ where: { id }, data: { photoFileId: fileId }, include: petInclude });
    await this.audit.log(ctx, 'PET_PHOTO_UPDATED', 'Pet', id);
    return this.svc.toPet(u);
  }

  @Get(':id/card')
  async card(@Ctx() ctx: RequestContext, @Param('id') id: string): Promise<PetCard> {
    const p = await this.ownPet(ctx, id);
    const today = lpDate();
    const now = new Date();
    const [vacs, treats, bookings] = await Promise.all([
      this.prisma.petVaccination.findMany({ where: { petId: id }, orderBy: [{ appliedAt: 'desc' }, { createdAt: 'desc' }] }),
      this.prisma.petTreatment.findMany({ where: { petId: id }, include: { doses: { orderBy: { dueAt: 'asc' } } }, orderBy: { startAt: 'desc' } }),
      this.prisma.petBooking.findMany({ where: { petId: id }, include: bookingInclude, orderBy: { startAt: 'desc' }, take: 30 }),
    ]);
    return {
      pet: this.svc.toPet(p),
      vaccinations: vacs.map((v) => this.toVaccination(v, today)),
      treatments: treats.map((t) => this.toTreatment(t, now)),
      bookings: await this.svc.bookingsOut(bookings),
    };
  }

  private toVaccination(v: { id: string; vaccine: string; appliedAt: string; nextAt: string | null; remindDaysBefore: number; vetName: string | null; proofFileId: string | null }, today: string): PetVaccinationDto {
    return {
      id: v.id,
      vaccine: v.vaccine,
      appliedAt: v.appliedAt,
      nextAt: v.nextAt,
      remindDaysBefore: v.remindDaysBefore,
      vetName: v.vetName,
      proofUrl: this.svc.fileUrl(v.proofFileId),
      status: vaccineStatus(v.nextAt, today),
    };
  }

  private toTreatment(
    t: { id: string; name: string; dose: string; everyHours: number; startAt: Date; days: number; notes: string | null; closedAt: Date | null; doses: { id: string; dueAt: Date; takenAt: Date | null }[] },
    now: Date,
  ): PetTreatmentDto {
    return {
      id: t.id,
      name: t.name,
      dose: t.dose,
      everyHours: t.everyHours,
      startAt: t.startAt.toISOString(),
      days: t.days,
      notes: t.notes,
      closedAt: t.closedAt?.toISOString() ?? null,
      taken: t.doses.filter((d) => d.takenAt).length,
      total: t.doses.length,
      doses: t.doses.map((d) => ({ id: d.id, dueAt: d.dueAt.toISOString(), takenAt: d.takenAt?.toISOString() ?? null, canMark: !t.closedAt && !d.takenAt && canMarkDose(d.dueAt, now) })),
    };
  }

  @Post(':id/vaccinations')
  async addVaccination(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: VaccinationDto): Promise<PetVaccinationDto> {
    const p = await this.ownPet(ctx, id);
    const today = lpDate();
    if (dto.appliedAt > today) throw new BadRequestException('La fecha de aplicación no puede ser futura');
    if (dto.nextAt && dto.nextAt <= dto.appliedAt) throw new BadRequestException('El refuerzo tiene que ser después de la aplicación');
    const proofFileId = dto.proofFileId ? await this.ownImage(ctx, dto.proofFileId, true) : null;
    const v = await this.prisma.petVaccination.create({
      data: { condominiumId: ctx.condominiumId, petId: p.id, vaccine: dto.vaccine.trim(), appliedAt: dto.appliedAt, nextAt: dto.nextAt ?? null, remindDaysBefore: dto.remindDaysBefore ?? 7, vetName: dto.vetName ?? null, proofFileId },
    });
    await this.audit.log(ctx, 'PET_VACCINATION_ADDED', 'PetVaccination', v.id, { petId: p.id, vaccine: v.vaccine });
    return this.toVaccination(v, today);
  }

  @Delete('vaccinations/:id')
  @HttpCode(204)
  async deleteVaccination(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const v = await this.prisma.petVaccination.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!v) throw new NotFoundException('Vacuna no encontrada');
    await this.ownPet(ctx, v.petId);
    await this.prisma.petVaccination.delete({ where: { id } });
    await this.audit.log(ctx, 'PET_VACCINATION_DELETED', 'PetVaccination', id, { petId: v.petId });
  }

  @Post(':id/treatments')
  async addTreatment(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: TreatmentDto): Promise<PetTreatmentDto> {
    const p = await this.ownPet(ctx, id);
    const startAt = lpInstant(dto.startDate, dto.startTime);
    if (startAt.getTime() < Date.now() - 7 * 86_400_000) throw new BadRequestException('El tratamiento no puede empezar hace más de 7 días');
    let due: Date[];
    try {
      due = doseSchedule(startAt, dto.everyHours, dto.days);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const t = await this.prisma.petTreatment.create({
      data: {
        condominiumId: ctx.condominiumId,
        petId: p.id,
        name: dto.name.trim(),
        dose: dto.dose.trim(),
        everyHours: dto.everyHours,
        days: dto.days,
        startAt,
        notes: dto.notes?.trim() || null,
        doses: { createMany: { data: due.map((dueAt) => ({ dueAt })) } },
      },
      include: { doses: { orderBy: { dueAt: 'asc' } } },
    });
    await this.audit.log(ctx, 'PET_TREATMENT_ADDED', 'PetTreatment', t.id, { petId: p.id, doses: due.length });
    return this.toTreatment(t, new Date());
  }

  @Post('treatments/:id/close')
  @HttpCode(200)
  async closeTreatment(@Ctx() ctx: RequestContext, @Param('id') id: string): Promise<PetTreatmentDto> {
    const t = await this.prisma.petTreatment.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!t) throw new NotFoundException('Tratamiento no encontrado');
    await this.ownPet(ctx, t.petId);
    const u = await this.prisma.petTreatment.update({ where: { id }, data: { closedAt: t.closedAt ?? new Date() }, include: { doses: { orderBy: { dueAt: 'asc' } } } });
    await this.audit.log(ctx, 'PET_TREATMENT_CLOSED', 'PetTreatment', id);
    return this.toTreatment(u, new Date());
  }

  /** Marca una dosis dada: desde 2 h antes de la hora prevista y una sola vez. */
  @Post('doses/:id')
  @HttpCode(200)
  async takeDose(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const d = await this.prisma.petDose.findFirst({ where: { id, treatment: { condominiumId: ctx.condominiumId } }, include: { treatment: true } });
    if (!d) throw new NotFoundException('Dosis no encontrada');
    await this.ownPet(ctx, d.treatment.petId);
    if (d.treatment.closedAt) throw new ConflictException('El tratamiento ya está cerrado');
    if (d.takenAt) throw new ConflictException('Esa dosis ya está marcada');
    if (!canMarkDose(d.dueAt)) throw new BadRequestException('Todavía no: la dosis se marca desde 2 horas antes');
    const u = await this.prisma.petDose.update({ where: { id }, data: { takenAt: new Date() } });
    await this.audit.log(ctx, 'PET_DOSE_TAKEN', 'PetDose', id, { treatmentId: d.treatmentId });
    return { id: u.id, takenAt: u.takenAt!.toISOString() };
  }

  @Get('services')
  async services(@Ctx() ctx: RequestContext): Promise<PetServiceDto[]> {
    await this.svc.ensureDefaults(ctx.condominiumId);
    const rows = await this.prisma.petServiceItem.findMany({ where: { condominiumId: ctx.condominiumId, active: true }, orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] });
    return rows.map(toService);
  }

  /** Residente: sus reservas. Administración: todas (`all`). */
  @Get('bookings')
  async bookings(@Ctx() ctx: RequestContext, @Query('all') all?: string, @Query('status') status?: string): Promise<PetBookingDto[]> {
    const st = status && (Object.values(PetBookingStatus) as string[]).includes(status) ? (status as PetBookingStatus) : undefined;
    const where: Prisma.PetBookingWhereInput = { condominiumId: ctx.condominiumId, ...(st ? { status: st } : {}) };
    if (!(all === 'true' && ctx.isManager)) where.unitId = { in: ctx.unitIds };
    const rows = await this.prisma.petBooking.findMany({ where, include: bookingInclude, orderBy: { startAt: 'desc' }, take: 300 });
    return this.svc.bookingsOut(rows);
  }

  /** La app manda qué quiere reservar; el precio lo calcula la API (noches × precio en hospedaje). */
  @Post('bookings')
  async book(@Ctx() ctx: RequestContext, @Body() dto: BookingDto): Promise<PetBookingDto> {
    const p = await this.ownPet(ctx, dto.petId);
    if (!ctx.unitIds.includes(p.unitId)) throw new ForbiddenException('Sólo la unidad reserva pa’ su mascota');
    if (!p.active) throw new BadRequestException('La mascota está dada de baja');
    const item = await this.prisma.petServiceItem.findFirst({ where: { id: dto.itemId, condominiumId: ctx.condominiumId, active: true } });
    if (!item) throw new NotFoundException('Servicio no encontrado');
    const today = lpDate();
    if (dto.date < today) throw new BadRequestException('Elegí una fecha desde hoy');
    let nights: number | null = null;
    let startAt: Date;
    let endAt: Date | null = null;
    if (item.period === 'NOCHE') {
      if (!dto.endDate) throw new BadRequestException('Indicá la fecha de salida');
      nights = nightsBetween(dto.date, dto.endDate);
      if (!nights) throw new BadRequestException('El hospedaje es de 1 a 60 noches');
      startAt = lpInstant(dto.date, dto.time ?? '09:00');
      endAt = lpInstant(dto.endDate, dto.time ?? '09:00');
    } else {
      if (!dto.time) throw new BadRequestException('Elegí la hora');
      startAt = lpInstant(dto.date, dto.time);
      if (startAt.getTime() < Date.now()) throw new BadRequestException('Elegí una hora que no haya pasado');
    }
    const priceCents = bookingPrice(item, nights);
    const b = await this.prisma.petBooking.create({
      data: { condominiumId: ctx.condominiumId, petId: p.id, unitId: p.unitId, userId: ctx.userId, itemId: item.id, startAt, endAt, nights, notes: dto.notes?.trim() || null, priceCents, billing: dto.billing },
      include: bookingInclude,
    });
    // Pago ahora: el cargo va a la cuenta y se paga con la hoja de pago de siempre; queda SOLICITADA hasta que administración confirme.
    if (dto.billing === 'PAGO_AHORA' && priceCents > 0) {
      const charge = await this.finance.createCharge(
        ctx.condominiumId,
        { unitId: p.unitId, type: 'SERVICIO', period: `PET-${b.id}`, description: `${item.name} · ${p.name}`, amountCents: priceCents, dueDate: new Date() },
        { condominiumId: ctx.condominiumId, userId: ctx.userId },
      );
      await this.prisma.petBooking.update({ where: { id: b.id }, data: { chargeId: charge.id } });
      b.chargeId = charge.id;
    }
    await this.notifications.toRoles(ctx.condominiumId, ['ADMINISTRADOR'], {
      condominiumId: ctx.condominiumId,
      title: 'Nueva reserva pa’ mascota',
      body: `${item.name} pa’ ${p.name} (${p.unit.code}).`,
      data: { screen: 'mascotas', bookingId: b.id },
    });
    await this.audit.log(ctx, 'PET_BOOKING_CREATED', 'PetBooking', b.id, { itemId: item.id, priceCents, nights, billing: dto.billing });
    return (await this.svc.bookingsOut([b]))[0];
  }

  private async changeStatus(ctx: RequestContext, b: BookingRow, to: PetBookingStatus, extra: { assignedTo?: string; report?: string } = {}) {
    if (!canTransition(b.status, to)) throw new ConflictException(`No se puede pasar de ${b.status} a ${to}`);
    const u = await this.prisma.petBooking.update({ where: { id: b.id }, data: { status: to, ...extra }, include: bookingInclude });
    if (to === 'CANCELADA' && b.chargeId) {
      // Si se pagó antes de cancelar, la devolución la gestiona administración en Finanzas.
      await this.prisma.charge.updateMany({ where: { id: b.chargeId, status: 'PENDING' }, data: { status: 'VOID' } });
    }
    if (to === 'FINALIZADA' && b.billing === 'EXPENSAS' && b.priceCents > 0 && !b.chargeId) {
      const charge = await this.finance.createCharge(
        ctx.condominiumId,
        { unitId: b.unitId, type: 'SERVICIO', period: `PET-${b.id}`, description: `${b.item.name} · ${b.pet.name}`, amountCents: b.priceCents, dueDate: new Date() },
        { condominiumId: ctx.condominiumId, userId: ctx.userId },
      );
      await this.prisma.petBooking.update({ where: { id: b.id }, data: { chargeId: charge.id } });
      u.chargeId = charge.id;
    }
    const msg: Record<PetBookingStatus, string> = {
      SOLICITADA: 'quedó solicitada',
      CONFIRMADA: 'está confirmada',
      EN_CURSO: 'está en curso',
      FINALIZADA: 'terminó. ¡Contanos qué tal!',
      CANCELADA: 'fue cancelada',
    };
    await this.notifications.toUnit(b.unitId, {
      condominiumId: ctx.condominiumId,
      title: `${b.item.name} · ${b.pet.name}`,
      body: `La reserva ${msg[to]}.`,
      data: { screen: 'mascotas', bookingId: b.id },
    });
    const out = (await this.svc.bookingsOut([u]))[0];
    this.realtime.toUser(b.userId, RealtimeEvent.PET_BOOKING, out);
    await this.audit.log(ctx, `PET_BOOKING_${to}`, 'PetBooking', b.id, { from: b.status });
    return out;
  }

  @Post('bookings/:id/cancel')
  @HttpCode(200)
  async cancel(@Ctx() ctx: RequestContext, @Param('id') id: string): Promise<PetBookingDto> {
    const b = await this.prisma.petBooking.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: bookingInclude });
    if (!b || !ctx.unitIds.includes(b.unitId)) throw new NotFoundException('Reserva no encontrada');
    if (!residentCanCancel(b.status)) throw new ConflictException('Sólo se cancela una reserva solicitada o confirmada');
    return this.changeStatus(ctx, b, 'CANCELADA');
  }

  @Post('bookings/:id/rate')
  @HttpCode(200)
  async rate(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: RateDto): Promise<PetBookingDto> {
    const b = await this.prisma.petBooking.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: bookingInclude });
    if (!b || !ctx.unitIds.includes(b.unitId)) throw new NotFoundException('Reserva no encontrada');
    if (b.status !== 'FINALIZADA') throw new ConflictException('Se califica cuando el servicio terminó');
    const u = await this.prisma.petBooking.update({ where: { id }, data: { rating: dto.rating }, include: bookingInclude });
    await this.audit.log(ctx, 'PET_BOOKING_RATED', 'PetBooking', id, { rating: dto.rating });
    return (await this.svc.bookingsOut([u]))[0];
  }

  /** Consejos que aplican a tus mascotas según especie y edad. */
  @Get('tips')
  async tips(@Ctx() ctx: RequestContext): Promise<PetTipDto[]> {
    await this.svc.ensureDefaults(ctx.condominiumId);
    const today = lpDate();
    const pets = (await this.myPets(ctx)).map((p) => ({ name: p.name, species: p.species, months: ageMonths(p.birthDate, today) }));
    const [tips, reads] = await Promise.all([
      this.prisma.petTip.findMany({ where: { condominiumId: ctx.condominiumId, active: true }, orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }] }),
      this.prisma.petTipRead.findMany({ where: { userId: ctx.userId, tip: { condominiumId: ctx.condominiumId } } }),
    ]);
    return tips
      .map((t) => {
        const forPets = pets.filter((p) => tipApplies(t, p)).map((p) => p.name);
        const r = reads.find((x) => x.tipId === t.id);
        return { ...this.toTip(t), read: !!r, helpful: r?.helpful ?? null, forPets };
      })
      .filter((t) => !pets.length ? t.species === null : t.forPets.length > 0);
  }

  private toTip(t: { id: string; kind: PetTipKind; species: PetSpecies | null; minMonths: number | null; maxMonths: number | null; title: string; body: string; active: boolean }): PetTipDto {
    return { id: t.id, kind: t.kind, species: t.species, minMonths: t.minMonths, maxMonths: t.maxMonths, title: t.title, body: t.body, active: t.active, read: false, helpful: null, forPets: [] };
  }

  @Post('tips/:id/read')
  @HttpCode(200)
  async readTip(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: ReadDto) {
    const t = await this.prisma.petTip.findFirst({ where: { id, condominiumId: ctx.condominiumId, active: true } });
    if (!t) throw new NotFoundException('Consejo no encontrado');
    await this.prisma.petTipRead.upsert({
      where: { tipId_userId: { tipId: id, userId: ctx.userId } },
      create: { tipId: id, userId: ctx.userId, helpful: dto.helpful ?? null },
      update: dto.helpful === undefined ? {} : { helpful: dto.helpful },
    });
    return { ok: true as const };
  }

  @Get('vets')
  async vets(@Ctx() ctx: RequestContext): Promise<VetDto[]> {
    await this.svc.ensureDefaults(ctx.condominiumId);
    const rows = await this.prisma.vetContact.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: [{ is24h: 'desc' }, { sortOrder: 'asc' }] });
    return rows.map(toVet);
  }

  // ---------------------------------------------------------------- Administración

  @Get('admin')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async admin(@Ctx() ctx: RequestContext, @Query('unitId') unitId?: string, @Query('species') species?: string, @Query('overdue') overdue?: string): Promise<PetAdminRow[]> {
    const sp = species && (Object.values(PetSpecies) as string[]).includes(species) ? (species as PetSpecies) : undefined;
    const rows = await this.prisma.pet.findMany({
      where: { condominiumId: ctx.condominiumId, ...(unitId ? { unitId } : {}), ...(sp ? { species: sp } : {}) },
      include: { ...petInclude, vaccinations: { select: { vaccine: true, appliedAt: true, nextAt: true } } },
      orderBy: [{ unit: { code: 'asc' } }, { name: 'asc' }],
    });
    const today = lpDate();
    const out = rows.map((p) => {
      const latest = new Map<string, string | null>();
      for (const v of [...p.vaccinations].sort((a, b) => (a.appliedAt < b.appliedAt ? -1 : 1))) latest.set(v.vaccine.toLowerCase(), v.nextAt);
      const st = [...latest.values()].map((n) => vaccineStatus(n, today));
      return { ...this.svc.toPet(p), vaccinesOverdue: st.filter((s) => s === 'vencida').length, vaccinesDue: st.filter((s) => s === 'por_vencer').length };
    });
    return overdue === 'true' ? out.filter((p) => p.vaccinesOverdue > 0) : out;
  }

  @Patch('bookings/:id')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async updateBooking(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: BookingPatchDto): Promise<PetBookingDto> {
    const b = await this.prisma.petBooking.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: bookingInclude });
    if (!b) throw new NotFoundException('Reserva no encontrada');
    const extra = { ...(dto.assignedTo !== undefined ? { assignedTo: dto.assignedTo.trim() || null } : {}), ...(dto.report !== undefined ? { report: dto.report.trim() || null } : {}) } as { assignedTo?: string; report?: string };
    if (dto.status && dto.status !== b.status) return this.changeStatus(ctx, b, dto.status, extra);
    const u = await this.prisma.petBooking.update({ where: { id }, data: extra, include: bookingInclude });
    await this.audit.log(ctx, 'PET_BOOKING_UPDATED', 'PetBooking', id, { fields: Object.keys(extra) });
    return (await this.svc.bookingsOut([u]))[0];
  }

  @Get('admin/services')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async adminServices(@Ctx() ctx: RequestContext): Promise<PetServiceDto[]> {
    await this.svc.ensureDefaults(ctx.condominiumId);
    const rows = await this.prisma.petServiceItem.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }] });
    return rows.map(toService);
  }

  @Post('admin/services')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async createService(@Ctx() ctx: RequestContext, @Body() dto: ServiceDto): Promise<PetServiceDto> {
    const s = await this.prisma.petServiceItem.create({ data: { ...dto, condominiumId: ctx.condominiumId, description: dto.description ?? null } });
    await this.audit.log(ctx, 'PET_SERVICE_CREATED', 'PetServiceItem', s.id, { name: s.name, priceCents: s.priceCents });
    return toService(s);
  }

  @Patch('admin/services/:id')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async updateService(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: ServicePatchDto): Promise<PetServiceDto> {
    const s = await this.prisma.petServiceItem.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!s) throw new NotFoundException('Servicio no encontrado');
    const u = await this.prisma.petServiceItem.update({ where: { id }, data: dto });
    await this.audit.log(ctx, 'PET_SERVICE_UPDATED', 'PetServiceItem', id, { ...dto });
    return toService(u);
  }

  @Get('admin/tips')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async adminTips(@Ctx() ctx: RequestContext): Promise<PetTipDto[]> {
    await this.svc.ensureDefaults(ctx.condominiumId);
    const rows = await this.prisma.petTip.findMany({ where: { condominiumId: ctx.condominiumId }, orderBy: [{ kind: 'asc' }, { createdAt: 'asc' }] });
    return rows.map((t) => this.toTip(t));
  }

  @Post('admin/tips')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async createTip(@Ctx() ctx: RequestContext, @Body() dto: TipDto): Promise<PetTipDto> {
    if (dto.minMonths != null && dto.maxMonths != null && dto.minMonths > dto.maxMonths) throw new BadRequestException('La edad mínima supera a la máxima');
    const t = await this.prisma.petTip.create({ data: { condominiumId: ctx.condominiumId, kind: dto.kind, species: dto.species ?? null, minMonths: dto.minMonths ?? null, maxMonths: dto.maxMonths ?? null, title: dto.title.trim(), body: dto.body.trim() } });
    await this.audit.log(ctx, 'PET_TIP_CREATED', 'PetTip', t.id, { title: t.title });
    return this.toTip(t);
  }

  @Patch('admin/tips/:id')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async updateTip(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: TipPatchDto): Promise<PetTipDto> {
    const t = await this.prisma.petTip.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!t) throw new NotFoundException('Consejo no encontrado');
    const u = await this.prisma.petTip.update({ where: { id }, data: dto });
    await this.audit.log(ctx, 'PET_TIP_UPDATED', 'PetTip', id, { fields: Object.keys(dto) });
    return this.toTip(u);
  }

  @Post('admin/vets')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async createVet(@Ctx() ctx: RequestContext, @Body() dto: VetDtoIn): Promise<VetDto> {
    const v = await this.prisma.vetContact.create({ data: { ...dto, condominiumId: ctx.condominiumId, address: dto.address ?? null } });
    await this.audit.log(ctx, 'PET_VET_CREATED', 'VetContact', v.id, { name: v.name });
    return toVet(v);
  }

  @Patch('admin/vets/:id')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async updateVet(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: VetPatchDto): Promise<VetDto> {
    const v = await this.prisma.vetContact.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!v) throw new NotFoundException('Veterinaria no encontrada');
    const u = await this.prisma.vetContact.update({ where: { id }, data: dto });
    await this.audit.log(ctx, 'PET_VET_UPDATED', 'VetContact', id, { fields: Object.keys(dto) });
    return toVet(u);
  }

  @Delete('admin/vets/:id')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  @HttpCode(204)
  async deleteVet(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const v = await this.prisma.vetContact.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!v) throw new NotFoundException('Veterinaria no encontrada');
    await this.prisma.vetContact.delete({ where: { id } });
    await this.audit.log(ctx, 'PET_VET_DELETED', 'VetContact', id, { name: v.name });
  }

  @Put('rules')
  @Roles('ADMINISTRADOR', 'ORG_ADMIN')
  async setRules(@Ctx() ctx: RequestContext, @Body() dto: RulesDto) {
    const rules = dto.rules.map((r) => r.trim()).filter(Boolean);
    await this.prisma.condominium.update({ where: { id: ctx.condominiumId }, data: { petRules: rules } });
    await this.audit.log(ctx, 'PET_RULES_UPDATED', 'Condominium', ctx.condominiumId, { count: rules.length });
    return { rules };
  }
}

@Module({ imports: [FinanceModule], controllers: [PetsController], providers: [PetsService] })
export class PetsModule {}
