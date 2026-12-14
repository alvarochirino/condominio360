import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { ModuleKey, Role } from '@prisma/client';
import type { AuthUser, RequestContext } from './context';

export const IS_PUBLIC = 'isPublic';
export const IS_INTERNAL = 'isInternal';
export const NO_CONDO = 'noCondominium';
export const ROLES = 'roles';
export const REQUIRED_MODULE = 'requiredModule';

/** Ruta sin autenticación. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Ruta sólo para servicios internos (gateway OCPP) con X-Internal-Key. */
export const Internal = () => SetMetadata(IS_INTERNAL, true);
/** Ruta autenticada que no necesita condominio activo. */
export const NoCondominium = () => SetMetadata(NO_CONDO, true);
/** Exige uno de los roles en el condominio activo (el superadministrador siempre pasa). */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES, roles);
/** Exige que el módulo esté activo en el condominio. */
export const RequireModule = (key: ModuleKey) => SetMetadata(REQUIRED_MODULE, key);

export const Ctx = createParamDecorator((_: unknown, ec: ExecutionContext): RequestContext => {
  return ec.switchToHttp().getRequest().ctx;
});

export const CurrentUser = createParamDecorator((_: unknown, ec: ExecutionContext): AuthUser => {
  return ec.switchToHttp().getRequest().user;
});
