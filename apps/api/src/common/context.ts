import { BadRequestException, ForbiddenException } from '@nestjs/common';
import type { ModuleKey, Role } from '@prisma/client';
import { FINANCE_ROLES, MANAGER_ROLES, STAFF_ROLES } from '@condominio360/shared';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  isSuperAdmin: boolean;
}

/**
 * Contexto de la petición: usuario autenticado + condominio activo y sus permisos.
 * Lo construye AccessGuard y se inyecta con el decorador @Ctx().
 */
export class RequestContext {
  constructor(
    public readonly user: AuthUser,
    public readonly condominiumId: string,
    public readonly roles: Role[],
    public readonly unitIds: string[],
    public readonly modules: ModuleKey[],
    public readonly ip?: string,
  ) {}

  get userId() {
    return this.user.id;
  }

  hasRole(...roles: Role[]) {
    return this.user.isSuperAdmin || this.roles.some((r) => roles.includes(r));
  }

  get isStaff() {
    return this.hasRole(...(STAFF_ROLES as Role[]));
  }

  get isFinance() {
    return this.hasRole(...(FINANCE_ROLES as Role[]));
  }

  get isManager() {
    return this.hasRole(...(MANAGER_ROLES as Role[]));
  }

  get isGuard() {
    return this.hasRole('GUARDIA');
  }

  /**
   * Resuelve la unidad sobre la que actúa la petición.
   * - Residente: la unidad indicada debe ser suya; si no indica, la primera.
   * - Personal: debe indicar la unidad.
   */
  resolveUnit(unitId?: string | null): string {
    if (unitId) {
      if (this.unitIds.includes(unitId) || this.isStaff || this.isGuard) return unitId;
      throw new ForbiddenException('La unidad no pertenece a tu cuenta');
    }
    if (this.unitIds.length > 0) return this.unitIds[0];
    throw new BadRequestException('Indicá la unidad (unitId)');
  }

  /** Lanza 403 si un residente intenta ver datos de una unidad ajena. */
  assertUnitAccess(unitId: string) {
    if (this.isStaff || this.isGuard || this.unitIds.includes(unitId)) return;
    throw new ForbiddenException('No tenés acceso a esta unidad');
  }
}
