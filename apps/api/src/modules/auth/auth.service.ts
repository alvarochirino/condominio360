import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { createHash, randomBytes } from 'crypto';
import type { Me } from '@condominio360/shared';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../../common/audit.service';
import type { JwtPayload } from '../../common/access.guard';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly cfg: ConfigService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string, ip?: string) {
    const user = await this.prisma.user.findUnique({ where: { email: email.toLowerCase().trim() } });
    if (!user || !user.active || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException('Correo o contraseña incorrectos');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const tokens = await this.issueTokens(user);
    await this.audit.log({ userId: user.id, ip }, 'LOGIN', 'User', user.id);
    return { ...tokens, user: await this.me(user.id) };
  }

  async refresh(refreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: sha256(refreshToken) },
      include: { user: true },
    });
    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.active) {
      throw new UnauthorizedException('Sesión vencida, ingresá de nuevo');
    }
    // Rotación: el refresh token usado se revoca.
    await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
    return this.issueTokens(stored.user);
  }

  async logout(refreshToken?: string) {
    if (!refreshToken) return { ok: true };
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: sha256(refreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { ok: true };
  }

  async changePassword(userId: string, current: string, next: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await bcrypt.compare(current, user.passwordHash))) {
      throw new BadRequestException('La contraseña actual no coincide');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await bcrypt.hash(next, 10) },
    });
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
    return { ok: true };
  }

  async me(userId: string): Promise<Me> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        memberships: {
          where: { active: true },
          include: {
            condominium: {
              include: { organization: true, modules: { where: { enabled: true } } },
            },
          },
        },
        unitResidencies: { where: { endDate: null }, include: { unit: true } },
      },
    });
    // Un usuario puede tener varios roles en un condominio: se presenta el de mayor jerarquía.
    const rank = ['SUPER_ADMIN', 'ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'TECNICO', 'GUARDIA', 'RESIDENTE'];
    const byCondo = new Map<string, (typeof user.memberships)[number]>();
    for (const m of user.memberships) {
      const prev = byCondo.get(m.condominiumId);
      if (!prev || rank.indexOf(m.role) < rank.indexOf(prev.role)) byCondo.set(m.condominiumId, m);
    }
    const memberships = [...byCondo.values()].map((m) => ({
        condominiumId: m.condominiumId,
        condominiumName: m.condominium.name,
        organizationName: m.condominium.organization.name,
        role: m.role,
        modules: m.condominium.modules.map((x) => x.key),
        units: user.unitResidencies
          .filter((r) => r.unit.condominiumId === m.condominiumId)
          .map((r) => ({ id: r.unit.id, code: r.unit.code })),
    }));

    // Perfil corporativo del prototipo: el superadministrador ve todos los condominios y el ORG_ADMIN,
    // todos los de su organización (mismo criterio que AccessGuard).
    const corpOrgs = [...new Set(user.memberships.filter((m) => m.role === 'ORG_ADMIN').map((m) => m.condominium.organizationId))];
    if (user.isSuperAdmin || corpOrgs.length) {
      const extra = await this.prisma.condominium.findMany({
        where: { id: { notIn: [...byCondo.keys()] }, ...(user.isSuperAdmin ? {} : { organizationId: { in: corpOrgs } }) },
        include: { organization: true, modules: { where: { enabled: true } } },
        orderBy: { name: 'asc' },
      });
      for (const c of extra) {
        memberships.push({
          condominiumId: c.id,
          condominiumName: c.name,
          organizationName: c.organization.name,
          role: user.isSuperAdmin ? 'SUPER_ADMIN' : 'ORG_ADMIN',
          modules: c.modules.map((x) => x.key),
          units: [],
        });
      }
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      isSuperAdmin: user.isSuperAdmin,
      memberships,
    };
  }

  private async issueTokens(user: { id: string; email: string; fullName: string; isSuperAdmin: boolean }) {
    const payload: JwtPayload = { sub: user.id, email: user.email, name: user.fullName, sa: user.isSuperAdmin };
    const accessToken = await this.jwt.signAsync(payload);
    const refreshToken = randomBytes(48).toString('base64url');
    const days = this.cfg.get<number>('jwt.refreshTtlDays') ?? 30;
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + days * 86_400_000),
      },
    });
    return { accessToken, refreshToken };
  }
}
