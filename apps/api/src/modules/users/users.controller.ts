import { Body, ConflictException, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { IsBoolean, IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';

class CreateUserDto {
  @IsEmail() email: string;
  @IsString() fullName: string;
  @IsOptional() @IsString() phone?: string;
  @IsEnum(Role) role: Role;
  @IsOptional() @IsString() @MinLength(8) password?: string;
}

class UpdateMembershipDto {
  @IsBoolean() active: boolean;
}

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Usuarios del condominio activo con sus roles. */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR')
  @Get()
  async list(@Ctx() ctx: RequestContext, @Query('role') role?: Role, @Query('search') search?: string) {
    const memberships = await this.prisma.membership.findMany({
      where: {
        condominiumId: ctx.condominiumId,
        ...(role ? { role } : {}),
        ...(search
          ? { user: { OR: [{ fullName: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }] } }
          : {}),
      },
      include: { user: { select: { id: true, email: true, fullName: true, phone: true, lastLoginAt: true } } },
      orderBy: { user: { fullName: 'asc' } },
    });
    return memberships.map((m) => ({ membershipId: m.id, role: m.role, active: m.active, ...m.user }));
  }

  /**
   * Alta de personal (guardia, contador, técnico, administración) en el condominio activo.
   * Si no se envía contraseña se genera una temporal y se devuelve una sola vez.
   */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post()
  async create(@Ctx() ctx: RequestContext, @Body() dto: CreateUserDto) {
    if (dto.role === 'SUPER_ADMIN') throw new ConflictException('Rol no asignable');
    const email = dto.email.toLowerCase().trim();
    const tempPassword = dto.password ?? randomBytes(6).toString('base64url');
    const user = await this.prisma.user.upsert({
      where: { email },
      create: { email, fullName: dto.fullName, phone: dto.phone, passwordHash: await bcrypt.hash(tempPassword, 10) },
      update: {},
    });
    const exists = await this.prisma.membership.findUnique({
      where: { userId_condominiumId_role: { userId: user.id, condominiumId: ctx.condominiumId, role: dto.role } },
    });
    if (exists) throw new ConflictException('El usuario ya tiene ese rol en el condominio');
    await this.prisma.membership.create({ data: { userId: user.id, condominiumId: ctx.condominiumId, role: dto.role } });
    await this.audit.log(ctx, 'USER_ADDED', 'User', user.id, { role: dto.role });
    return { id: user.id, email: user.email, fullName: user.fullName, role: dto.role, temporaryPassword: dto.password ? undefined : tempPassword };
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Patch('memberships/:id')
  async setActive(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: UpdateMembershipDto) {
    const r = await this.prisma.membership.updateMany({
      where: { id, condominiumId: ctx.condominiumId },
      data: { active: dto.active },
    });
    await this.audit.log(ctx, dto.active ? 'MEMBERSHIP_ENABLED' : 'MEMBERSHIP_DISABLED', 'Membership', id);
    return { updated: r.count };
  }
}
