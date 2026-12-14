import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { ModuleKey, Role } from '@prisma/client';
import { timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuthUser, RequestContext } from './context';
import { IS_INTERNAL, IS_PUBLIC, NO_CONDO, REQUIRED_MODULE, ROLES } from './decorators';

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  sa: boolean;
}

/**
 * Guard global: autenticación JWT → condominio activo → roles → módulo activo.
 */
@Injectable()
export class AccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly cfg: ConfigService,
  ) {}

  private meta<T>(key: string, ec: ExecutionContext): T | undefined {
    return this.reflector.getAllAndOverride<T>(key, [ec.getHandler(), ec.getClass()]);
  }

  async canActivate(ec: ExecutionContext): Promise<boolean> {
    if (ec.getType() !== 'http') return true;
    const req = ec.switchToHttp().getRequest();

    if (this.meta<boolean>(IS_PUBLIC, ec)) return true;

    if (this.meta<boolean>(IS_INTERNAL, ec)) {
      const given = String(req.headers['x-internal-key'] ?? '');
      const expected = this.cfg.get<string>('ocpp.internalKey') ?? '';
      const a = Buffer.from(given);
      const b = Buffer.from(expected);
      if (a.length === 0 || a.length !== b.length || !timingSafeEqual(a, b)) {
        throw new UnauthorizedException('Clave interna inválida');
      }
      return true;
    }

    // 1) Autenticación
    const header = String(req.headers.authorization ?? '');
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;
    if (!token) throw new UnauthorizedException('Falta el token de acceso');
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(token);
    } catch {
      throw new UnauthorizedException('Token inválido o vencido');
    }
    const user: AuthUser = { id: payload.sub, email: payload.email, fullName: payload.name, isSuperAdmin: payload.sa };
    req.user = user;

    if (this.meta<boolean>(NO_CONDO, ec)) return true;

    // 2) Condominio activo
    let condominiumId = String(req.headers['x-condominium-id'] ?? '') || null;
    const memberships = await this.prisma.membership.findMany({
      where: { userId: user.id, active: true, ...(condominiumId ? { condominiumId } : {}) },
      select: { condominiumId: true, role: true },
    });
    if (!condominiumId) {
      const ids = [...new Set(memberships.map((m) => m.condominiumId))];
      if (ids.length === 1) condominiumId = ids[0];
      else throw new ForbiddenException('Indicá el condominio en la cabecera X-Condominium-Id');
    }
    const roles = memberships.filter((m) => m.condominiumId === condominiumId).map((m) => m.role) as Role[];
    // Administrador corporativo (ORG_ADMIN): actúa en todos los condominios de su organización.
    if (roles.length === 0 && !user.isSuperAdmin) {
      const corp = await this.prisma.membership.findFirst({
        where: { userId: user.id, active: true, role: 'ORG_ADMIN', condominium: { organization: { condominiums: { some: { id: condominiumId } } } } },
        select: { id: true },
      });
      if (corp) roles.push('ORG_ADMIN');
    }
    if (roles.length === 0 && !user.isSuperAdmin) {
      throw new ForbiddenException('No pertenecés a este condominio');
    }

    const [units, modules] = await Promise.all([
      this.prisma.unitResident.findMany({
        where: { userId: user.id, endDate: null, unit: { condominiumId } },
        select: { unitId: true },
        orderBy: { isPrimary: 'desc' },
      }),
      this.prisma.condominiumModule.findMany({ where: { condominiumId, enabled: true }, select: { key: true } }),
    ]);

    const ctx = new RequestContext(
      user,
      condominiumId,
      roles,
      units.map((u) => u.unitId),
      modules.map((m) => m.key),
      req.ip,
    );
    req.ctx = ctx;

    // 3) Roles
    const required = this.meta<Role[]>(ROLES, ec);
    if (required?.length && !ctx.hasRole(...required)) {
      throw new ForbiddenException('No tenés permisos para esta operación');
    }

    // 4) Módulo activo
    const mod = this.meta<ModuleKey>(REQUIRED_MODULE, ec);
    if (mod && !ctx.modules.includes(mod)) {
      throw new ForbiddenException(`El módulo ${mod} no está activo en este condominio`);
    }
    return true;
  }
}
