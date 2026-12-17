import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { EmergencyKind, ModuleKey, Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateNested, MaxLength, Matches, MinLength } from 'class-validator';
import type { Condominium, EmergencyContact } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { AuthUser, RequestContext } from '../../common/context';
import { Ctx, CurrentUser, NoCondominium, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { ForbiddenException } from '@nestjs/common';

type CondoWithModules = Prisma.CondominiumGetPayload<{ include: { modules: true } }>;

export function toCondominium(c: CondoWithModules): Condominium {
  return {
    id: c.id,
    organizationId: c.organizationId,
    name: c.name,
    address: c.address,
    city: c.city,
    timezone: c.timezone,
    logoUrl: c.logoUrl,
    settings: {
      currency: 'BOB',
      monthlyBudgetCents: c.monthlyBudgetCents,
      dueDay: c.dueDay,
      lateFeePercent: c.lateFeePercent,
      graceDays: c.graceDays,
      autoEmitExpensas: c.autoEmitExpensas,
      gateLabel: c.gateLabel,
      gatePhone: c.gatePhone,
      parcelPhotoRequired: c.parcelPhotoRequired,
    },
    modules: Object.values(ModuleKey).map((key) => ({
      key,
      enabled: key === 'CORE' || c.modules.some((m) => m.key === key && m.enabled),
    })),
  };
}

class SetModuleDto {
  @IsEnum(ModuleKey) key: ModuleKey;
  @IsBoolean() enabled: boolean;
}

class SettingsDto {
  @IsOptional() @IsInt() @Min(0) monthlyBudgetCents?: number;
  @IsOptional() @IsInt() @Min(1) @Max(28) dueDay?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(100) lateFeePercent?: number;
  @IsOptional() @IsInt() @Min(0) @Max(60) graceDays?: number;
  @IsOptional() @IsBoolean() autoEmitExpensas?: boolean;
  @IsOptional() @IsString() @MaxLength(40) gateLabel?: string;
  @IsOptional() @IsString() @MaxLength(30) gatePhone?: string;
  @IsOptional() @IsBoolean() parcelPhotoRequired?: boolean;
  @IsOptional() @IsString() name?: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() logoUrl?: string;
}

const PHONE = /^[+\d][\d\s-]{1,19}$/;
const toContact = (c: Prisma.EmergencyContactGetPayload<object>): EmergencyContact => ({
  id: c.id,
  kind: c.kind,
  label: c.label,
  phone: c.phone,
  sortOrder: c.sortOrder,
  active: c.active,
});

export class ContactDto {
  @IsEnum(EmergencyKind) kind: EmergencyKind;
  @IsString() @MinLength(2) @MaxLength(40) label: string;
  @IsString() @Matches(PHONE, { message: 'Teléfono inválido (sólo números, espacios, guiones y +)' }) phone: string;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
}

export class UpdateContactDto {
  @IsOptional() @IsEnum(EmergencyKind) kind?: EmergencyKind;
  @IsOptional() @IsString() @MinLength(2) @MaxLength(40) label?: string;
  @IsOptional() @IsString() @Matches(PHONE, { message: 'Teléfono inválido (sólo números, espacios, guiones y +)' }) phone?: string;
  @IsOptional() @IsInt() @Min(0) @Max(999) sortOrder?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}

class CreateOrganizationDto {
  @IsString() name: string;
  @IsOptional() @IsString() taxId?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() phone?: string;
}

class CreateCondominiumDto {
  @IsString() organizationId: string;
  @IsString() name: string;
  @IsOptional() @IsString() address?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @ValidateNested() @Type(() => SettingsDto) settings?: SettingsDto;
}

@ApiTags('condominiums')
@ApiBearerAuth()
@Controller()
export class CondominiumsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Condominios a los que el usuario tiene acceso. */
  @NoCondominium()
  @Get('condominiums')
  async list(@CurrentUser() user: AuthUser) {
    const rows = await this.prisma.condominium.findMany({
      where: user.isSuperAdmin ? {} : { memberships: { some: { userId: user.id, active: true } } },
      include: { modules: true },
      orderBy: { name: 'asc' },
    });
    return rows.map(toCondominium);
  }

  @Get('condominiums/current')
  async current(@Ctx() ctx: RequestContext) {
    const c = await this.prisma.condominium.findUnique({
      where: { id: ctx.condominiumId },
      include: { modules: true },
    });
    if (!c) throw new NotFoundException();
    return toCondominium(c);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('condominiums/current/modules')
  async setModule(@Ctx() ctx: RequestContext, @Body() dto: SetModuleDto) {
    await this.prisma.condominiumModule.upsert({
      where: { condominiumId_key: { condominiumId: ctx.condominiumId, key: dto.key } },
      create: { condominiumId: ctx.condominiumId, key: dto.key, enabled: dto.enabled },
      update: { enabled: dto.enabled },
    });
    await this.audit.log(ctx, dto.enabled ? 'MODULE_ENABLED' : 'MODULE_DISABLED', 'Condominium', ctx.condominiumId, { key: dto.key });
    return this.current(ctx);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('condominiums/current/settings')
  async settings(@Ctx() ctx: RequestContext, @Body() dto: SettingsDto) {
    await this.prisma.condominium.update({ where: { id: ctx.condominiumId }, data: dto });
    await this.audit.log(ctx, 'SETTINGS_UPDATED', 'Condominium', ctx.condominiumId, { ...dto });
    return this.current(ctx);
  }

  // --------- Contactos de emergencia (fase 9) ---------

  @Get('condominiums/current/contacts')
  async contacts(@Ctx() ctx: RequestContext, @Query('all') all?: string) {
    const rows = await this.prisma.emergencyContact.findMany({
      where: { condominiumId: ctx.condominiumId, ...(all === 'true' && ctx.isStaff ? {} : { active: true }) },
      orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    });
    return rows.map(toContact);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post('condominiums/current/contacts')
  async createContact(@Ctx() ctx: RequestContext, @Body() dto: ContactDto) {
    const c = await this.prisma.emergencyContact.create({ data: { ...dto, label: dto.label.trim(), phone: dto.phone.trim(), condominiumId: ctx.condominiumId } });
    await this.audit.log(ctx, 'CONTACT_CREATED', 'EmergencyContact', c.id, { label: c.label });
    return toContact(c);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('condominiums/current/contacts/:id')
  async updateContact(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: UpdateContactDto) {
    if (!(await this.prisma.emergencyContact.findFirst({ where: { id, condominiumId: ctx.condominiumId } }))) throw new NotFoundException('Contacto no encontrado');
    const c = await this.prisma.emergencyContact.update({ where: { id }, data: { ...dto, label: dto.label?.trim(), phone: dto.phone?.trim() } });
    await this.audit.log(ctx, 'CONTACT_UPDATED', 'EmergencyContact', id, { label: c.label, ...dto });
    return toContact(c);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @HttpCode(204)
  @Delete('condominiums/current/contacts/:id')
  async deleteContact(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    const c = await this.prisma.emergencyContact.findFirst({ where: { id, condominiumId: ctx.condominiumId } });
    if (!c) throw new NotFoundException('Contacto no encontrado');
    await this.prisma.emergencyContact.delete({ where: { id } });
    await this.audit.log(ctx, 'CONTACT_DELETED', 'EmergencyContact', id, { label: c.label });
  }

  // --------- Organizaciones (superadministración) ---------

  @NoCondominium()
  @Get('organizations')
  organizations(@CurrentUser() user: AuthUser) {
    if (!user.isSuperAdmin) throw new ForbiddenException();
    return this.prisma.organization.findMany({ include: { condominiums: { select: { id: true, name: true } } } });
  }

  @NoCondominium()
  @Post('organizations')
  createOrganization(@CurrentUser() user: AuthUser, @Body() dto: CreateOrganizationDto) {
    if (!user.isSuperAdmin) throw new ForbiddenException();
    return this.prisma.organization.create({ data: dto });
  }

  @NoCondominium()
  @Post('condominiums')
  async createCondominium(@CurrentUser() user: AuthUser, @Body() dto: CreateCondominiumDto) {
    if (!user.isSuperAdmin) {
      const isOrgAdmin = await this.prisma.membership.count({
        where: { userId: user.id, role: 'ORG_ADMIN', condominium: { organizationId: dto.organizationId } },
      });
      if (!isOrgAdmin) throw new ForbiddenException();
    }
    const c = await this.prisma.condominium.create({
      data: {
        organizationId: dto.organizationId,
        name: dto.name,
        address: dto.address,
        city: dto.city ?? 'Santa Cruz de la Sierra',
        ...dto.settings,
        modules: { create: [{ key: 'CORE', enabled: true }] },
        memberships: { create: { userId: user.id, role: user.isSuperAdmin ? 'SUPER_ADMIN' : 'ORG_ADMIN' } },
      },
      include: { modules: true },
    });
    return toCondominium(c);
  }
}
