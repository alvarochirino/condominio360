import type { Role } from '@condominio360/shared';
import { useAuth } from '../auth';
import bgControl from '../assets/fondos/control-room.webp';
import bgOwners from '../assets/fondos/copropietarios.webp';
import bgFinance from '../assets/fondos/expensas.webp';
import bgAreas from '../assets/fondos/areas-comunes.webp';
import bgAccess from '../assets/fondos/accesos.webp';
import bgEv from '../assets/fondos/movilidad.webp';
import bgEnergy from '../assets/fondos/energia.webp';
import bgMaint from '../assets/fondos/mantenimiento.webp';
import bgAnalytics from '../assets/fondos/indicadores.webp';
import bgPosts from '../assets/fondos/publicaciones.webp';
import bgLogin from '../assets/fondos/login-config.webp';
import bgPets from '../assets/fondos/mascotas.webp';
import bgPlatform from '../assets/fondos/plataforma.webp';

export { bgLogin };

/**
 * Qué ve cada perfil en el panel web. Refleja los @Roles de la API para que nadie vea secciones
 * cuyas consultas le responderían 403:
 * - Administración (corporativa o local): todo su condominio.
 * - Contador: Control Room, Copropietarios (saldos), Expensas y pagos e Indicadores.
 * - Técnico: Control Room, Movilidad eléctrica, Energía, Mantenimiento e Indicadores.
 * Plataforma, además, exige el perfil corporativo (lo filtra el Layout).
 */
const MANAGER: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN', 'ADMINISTRADOR'];
const ALL_STAFF: Role[] = [...MANAGER, 'CONTADOR', 'TECNICO'];

export type Section = { path: string; roles: Role[]; bg?: string };

export const SECTIONS: Record<string, Section> = {
  '/': { path: '/', roles: ALL_STAFF, bg: bgControl },
  '/unidades': { path: '/unidades', roles: [...MANAGER, 'CONTADOR'], bg: bgOwners },
  '/finanzas': { path: '/finanzas', roles: [...MANAGER, 'CONTADOR'], bg: bgFinance },
  '/reservas': { path: '/reservas', roles: MANAGER, bg: bgAreas },
  '/accesos': { path: '/accesos', roles: MANAGER, bg: bgAccess },
  '/smart-charge': { path: '/smart-charge', roles: [...MANAGER, 'TECNICO'], bg: bgEv },
  '/energia': { path: '/energia', roles: [...MANAGER, 'TECNICO'], bg: bgEnergy },
  '/mantenimiento': { path: '/mantenimiento', roles: [...MANAGER, 'TECNICO'], bg: bgMaint },
  '/indicadores': { path: '/indicadores', roles: ALL_STAFF, bg: bgAnalytics },
  '/mascotas': { path: '/mascotas', roles: MANAGER, bg: bgPets },
  '/plataforma': { path: '/plataforma', roles: ['SUPER_ADMIN', 'ORG_ADMIN'], bg: bgPlatform },
  '/publicaciones': { path: '/publicaciones', roles: MANAGER, bg: bgPosts },
  '/configuracion': { path: '/configuracion', roles: MANAGER, bg: bgLogin },
};

/** Permisos del usuario en el condominio activo. */
export function useAccess() {
  const { me, membership } = useAuth();
  const role = membership?.role;
  const isSuper = !!me?.isSuperAdmin;
  const has = (...roles: Role[]) => isSuper || (!!role && roles.includes(role));
  return {
    role,
    isManager: has(...MANAGER),
    has,
    canSee: (path: string) => {
      const s = SECTIONS[path];
      return !s || has(...s.roles);
    },
  };
}

/** Fondo de la sección según la ruta actual (la ruta más larga que coincida). */
export function backgroundFor(pathname: string): string {
  const key = Object.keys(SECTIONS)
    .filter((p) => p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(p + '/'))
    .sort((a, b) => b.length - a.length)[0];
  return (key && SECTIONS[key].bg) || bgControl;
}
