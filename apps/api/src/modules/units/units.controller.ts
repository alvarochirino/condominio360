import { Body, ConflictException, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma, ResidentType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Unit } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { FinanceService } from '../finance/finance.service';

const unitInclude = {
  residents: { where: { endDate: null }, include: { user: true } },
} satisfies Prisma.UnitInclude;
type UnitRow = Prisma.UnitGetPayload<{ include: typeof unitInclude }>;

export function toUnit(u: UnitRow, balanceCents?: number): Unit {
  return {
    id: u.id,
    code: u.code,
    block: u.block,
    floor: u.floor,
    areaM2: u.areaM2,
    coefficient: Number(u.coefficient),
    parkingSpots: u.parkingSpots,
    balanceCents,
    residents: u.residents.map((r) => ({
      id: r.id,
      userId: r.userId,
      fullName: r.user.fullName,
      email: r.user.email,
      phone: r.user.phone,
      type: r.type,
      isPrimary: r.isPrimary,
      rfidTag: r.rfidTag,
    })),
  };
}

class CreateUnitDto {
  @IsString() @MaxLength(20) code: string;
  @IsOptional() @IsString() block?: string;
  @IsOptional() @IsString() floor?: string;
  @IsOptional() @IsNumber() areaM2?: number;
  @IsNumber() @Min(0) @Max(1) coefficient: number;
  @IsOptional() @IsArray() @IsString({ each: true }) parkingSpots?: string[];
}

class AddResidentDto {
  @IsEmail() email: string;
  @IsString() fullName: string;
  @IsOptional() @IsString() phone?: string;
  @IsEnum(ResidentType) type: ResidentType;
  @IsOptional() @IsBoolean() isPrimary?: boolean;
  @IsOptional() @IsString() @MaxLength(20) rfidTag?: string;
  @IsOptional() @IsString() @MinLength(8) password?: string;
}

@ApiTags('units')
@ApiBearerAuth()
@Controller('units')
export class UnitsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly finance: FinanceService,
  ) {}

  private balances(condominiumId: string, unitIds?: string[]) {
    return this.finance.balances(condominiumId, unitIds);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'GUARDIA', 'TECNICO')
  @Get()
  async list(@Ctx() ctx: RequestContext, @Query('search') search?: string) {
    const units = await this.prisma.unit.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(search
          ? {
              OR: [
                { code: { contains: search, mode: 'insensitive' } },
                { residents: { some: { user: { fullName: { contains: search, mode: 'insensitive' } } } } },
              ],
            }
          : {}),
      },
      include: unitInclude,
      orderBy: { code: 'asc' },
    });
    const [bal, mora] = await Promise.all([this.balances(ctx.condominiumId), this.finance.moraUnits(ctx.condominiumId)]);
    return units.map((u) => ({ ...toUnit(u, bal.get(u.id) ?? 0), inMora: mora.has(u.id) }));
  }

  /** Unidades del usuario autenticado. */
  @Get('mine')
  async mine(@Ctx() ctx: RequestContext) {
    const units = await this.prisma.unit.findMany({ where: { id: { in: ctx.unitIds } }, include: unitInclude });
    const bal = await this.balances(ctx.condominiumId, ctx.unitIds);
    return units.map((u) => toUnit(u, bal.get(u.id) ?? 0));
  }

  @Get(':id')
  async get(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    ctx.assertUnitAccess(id);
    const u = await this.prisma.unit.findFirst({ where: { id, condominiumId: ctx.condominiumId }, include: unitInclude });
    if (!u) throw new NotFoundException('Unidad no encontrada');
    const bal = await this.balances(ctx.condominiumId, [id]);
    return toUnit(u, bal.get(id) ?? 0);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateUnitDto) {
    try {
      const u = await this.prisma.unit.create({
        data: { ...dto, parkingSpots: dto.parkingSpots ?? [], condominiumId: ctx.condominiumId },
        include: unitInclude,
      });
      await this.audit.log(ctx, 'UNIT_CREATED', 'Unit', u.id, { code: u.code });
      return toUnit(u, 0);
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Ya existe una unidad con ese código');
      }
      throw e;
    }
  }

  /** Vincula un copropietario, inquilino o familiar; crea la cuenta si no existe. */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post(':id/residents')
  async addResident(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: AddResidentDto) {
    const unit = await this.prisma.unit.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!unit) throw new NotFoundException('Unidad no encontrada');
    const email = dto.email.toLowerCase().trim();
    const tempPassword = dto.password ?? randomBytes(6).toString('base64url');
    const user = await this.prisma.user.upsert({
      where: { email },
      create: { email, fullName: dto.fullName, phone: dto.phone, passwordHash: await bcrypt.hash(tempPassword, 10) },
      update: {},
    });
    await this.prisma.$transaction([
      this.prisma.unitResident.upsert({
        where: { unitId_userId: { unitId: id, userId: user.id } },
        create: { unitId: id, userId: user.id, type: dto.type, isPrimary: dto.isPrimary ?? false, rfidTag: dto.rfidTag },
        update: { type: dto.type, isPrimary: dto.isPrimary ?? false, rfidTag: dto.rfidTag, endDate: null },
      }),
      this.prisma.membership.upsert({
        where: { userId_condominiumId_role: { userId: user.id, condominiumId: ctx.condominiumId, role: 'RESIDENTE' } },
        create: { userId: user.id, condominiumId: ctx.condominiumId, role: 'RESIDENTE' },
        update: { active: true },
      }),
    ]);
    await this.audit.log(ctx, 'RESIDENT_ADDED', 'Unit', id, { userId: user.id, type: dto.type });
    const updated = await this.get(ctx, id);
    return { ...updated, temporaryPassword: dto.password ? undefined : tempPassword };
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post(':id/residents/:residentId/end')
  async endResidency(@Ctx() ctx: RequestContext, @Param('id') id: string, @Param('residentId') residentId: string) {
    await this.prisma.unitResident.updateMany({
      where: { id: residentId, unitId: id, unit: { condominiumId: ctx.condominiumId } },
      data: { endDate: new Date(), rfidTag: null },
    });
    await this.audit.log(ctx, 'RESIDENT_REMOVED', 'Unit', id, { residentId });
    return this.get(ctx, id);
  }
}
