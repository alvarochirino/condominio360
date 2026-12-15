import { Body, ConflictException, Controller, ForbiddenException, Get, Module, NotFoundException, Param, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ModuleKey } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsInt, IsOptional, Max, Min } from 'class-validator';
import { ALL_MODULES, packageLabel, shortName, type AuditEntry, type PlatformCondominium } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { auditText } from './audit-text';

class ModuleDto {
  @IsBoolean() enabled: boolean;
}

class AuditQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

const CONTRACTABLE = new Set<string>(ALL_MODULES.map((m) => m.key));

/**
 * Plataforma multicondominio (W10, sólo perfil corporativo): condominios de la organización con sus
 * módulos contratados, y auditoría de cada acción. El administrador local no accede.
 */
@ApiTags('platform')
@ApiBearerAuth()
@Roles('ORG_ADMIN', 'SUPER_ADMIN')
@Controller('platform')
export class PlatformController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Condominios visibles para el perfil corporativo: los de la organización del condominio activo. */
  private async scope(ctx: RequestContext) {
    const c = await this.prisma.condominium.findUniqueOrThrow({ where: { id: ctx.condominiumId }, select: { organizationId: true } });
    return { organizationId: c.organizationId };
  }

  @Get('condominiums')
  async condominiums(@Ctx() ctx: RequestContext): Promise<PlatformCondominium[]> {
    const { organizationId } = await this.scope(ctx);
    const rows = await this.prisma.condominium.findMany({ where: { organizationId }, orderBy: { createdAt: 'asc' }, select: { id: true } });
    return Promise.all(rows.map((r) => this.row(r.id)));
  }

  private async row(id: string): Promise<PlatformCondominium> {
    const [c, units, chargers] = await Promise.all([
      this.prisma.condominium.findUniqueOrThrow({ where: { id }, include: { modules: true, energySite: true } }),
      this.prisma.unit.count({ where: { condominiumId: id } }),
      this.prisma.charger.count({ where: { condominiumId: id } }),
    ]);
    const on = (key: ModuleKey) => key === 'CORE' || c.modules.some((m) => m.key === key && m.enabled);
    const modules = Object.fromEntries(Object.values(ModuleKey).map((k) => [k, on(k)])) as PlatformCondominium['modules'];
    return {
      id: c.id,
      name: c.name,
      shortName: shortName(c.name),
      address: c.address,
      units,
      package: packageLabel(Object.values(ModuleKey).filter(on)),
      modules,
      infra: { solar: (c.energySite?.pvKwp ?? 0) > 0, chargers: chargers > 0 },
    };
  }

  /** Activa o desactiva un módulo contratado de un condominio de la organización. */
  @Put('condominiums/:id/modules/:key')
  async setModule(@Ctx() ctx: RequestContext, @Param('id') id: string, @Param('key') key: string, @Body() dto: ModuleDto) {
    if (!CONTRACTABLE.has(key)) throw new NotFoundException('Módulo desconocido');
    const { organizationId } = await this.scope(ctx);
    const target = await this.prisma.condominium.findUnique({ where: { id }, select: { organizationId: true } });
    if (!target) throw new NotFoundException();
    if (target.organizationId !== organizationId && !ctx.user.isSuperAdmin) throw new ForbiddenException();
    const current = await this.row(id);
    if (dto.enabled && ((key === 'SMART_ENERGY' && !current.infra.solar) || (key === 'SMART_CHARGE' && !current.infra.chargers))) {
      throw new ConflictException('Sin infraestructura instalada');
    }
    await this.prisma.condominiumModule.upsert({
      where: { condominiumId_key: { condominiumId: id, key: key as ModuleKey } },
      create: { condominiumId: id, key: key as ModuleKey, enabled: dto.enabled },
      update: { enabled: dto.enabled },
    });
    await this.audit.log({ condominiumId: id, userId: ctx.userId, ip: ctx.ip }, dto.enabled ? 'MODULE_ENABLED' : 'MODULE_DISABLED', 'Condominium', id, { key });
    return this.row(id);
  }

  /** Últimas acciones registradas en los condominios de la organización. */
  @Get('audit')
  async auditLog(@Ctx() ctx: RequestContext, @Query() q: AuditQuery): Promise<{ total: number; items: AuditEntry[] }> {
    const { organizationId } = await this.scope(ctx);
    const where = { condominium: { organizationId } };
    const [total, rows] = await Promise.all([
      this.prisma.auditLog.count({ where }),
      this.prisma.auditLog.findMany({
        where,
        include: { user: { select: { fullName: true } }, condominium: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: q.limit ?? 25,
      }),
    ]);
    return {
      total,
      items: rows.map((a) => ({
        id: a.id,
        at: a.createdAt.toISOString(),
        userName: a.user?.fullName ?? 'Sistema',
        condominiumName: a.condominium ? shortName(a.condominium.name) : '–',
        action: auditText(a.action, a.entity, a.data as Record<string, unknown> | null),
      })),
    };
  }
}

@Module({ controllers: [PlatformController] })
export class PlatformModule {}
