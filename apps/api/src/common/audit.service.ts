import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { RequestContext } from './context';

export interface AuditActor {
  condominiumId?: string | null;
  userId?: string | null;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(private readonly prisma: PrismaService) {}

  async log(
    ctx: Pick<RequestContext, 'condominiumId' | 'userId' | 'ip'> | AuditActor | null,
    action: string,
    entity: string,
    entityId?: string | null,
    data?: Record<string, unknown>,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          condominiumId: ctx?.condominiumId ?? null,
          userId: ctx?.userId ?? null,
          ip: ctx?.ip ?? null,
          action,
          entity,
          entityId: entityId ?? null,
          data: (data ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      });
    } catch (e) {
      // La auditoría nunca debe romper la operación principal.
      this.logger.error(`No se pudo registrar auditoría ${action}: ${(e as Error).message}`);
    }
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
