import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useOutletContext } from 'react-router-dom';
import { LABELS, type Role } from '@condominio360/shared';
import { useAuth } from '../auth';
import { useRealtime } from '../realtime';
import { Icon, type IconName } from './Icon';
import { backgroundFor, useAccess } from '../lib/access';

/**
 * Marco del prototipo admin v0.1 (aside + .top), mismo HTML y clases que `renderNav`/`renderTop`.
 * Orden, textos y módulo de cada ítem del `NAV` del prototipo (`allowed`: módulo contratado o perfil corporativo).
 * Publicaciones y Configuración quedan al final (no están en el NAV del prototipo).
 */
type NavItem = { to: string; icon: IconName; label: string; end?: boolean; module?: string; corp?: boolean };

const NAV: NavItem[] = [
  { to: '/', icon: 'n-control', label: 'Control Room', end: true },
  { to: '/unidades', icon: 'n-owners', label: 'Copropietarios', module: 'COMMUNITY' },
  { to: '/finanzas', icon: 'n-finance', label: 'Expensas y pagos', module: 'PAY' },
  { to: '/reservas', icon: 'n-areas', label: 'Áreas comunes', module: 'COMMUNITY' },
  { to: '/accesos', icon: 'n-access', label: 'Accesos y paquetería', module: 'ACCESS' },
  { to: '/smart-charge', icon: 'n-ev', label: 'Movilidad eléctrica', module: 'SMART_CHARGE' },
  { to: '/energia', icon: 'n-energy', label: 'Energía · EMS', module: 'SMART_ENERGY' },
  { to: '/mantenimiento', icon: 'n-maint', label: 'Mantenimiento', module: 'FACILITY' },
  { to: '/indicadores', icon: 'n-analytics', label: 'Indicadores', module: 'ANALYTICS' },
  { to: '/mascotas', icon: 'n-pets', label: 'Mascotas', module: 'PETS' },
  { to: '/plataforma', icon: 'n-platform', label: 'Plataforma', corp: true },
  { to: '/publicaciones', icon: 'n-posts', label: 'Publicaciones', module: 'COMMUNITY' },
  { to: '/configuracion', icon: 'n-settings', label: 'Configuración' },
];

const CORP_ROLES: Role[] = ['SUPER_ADMIN', 'ORG_ADMIN'];

/** Perfil activo del selector #rsel: las vistas corporativas (comparación, Plataforma) dependen de él. */
export type LayoutContext = { corpView: boolean };
export const useLayout = () => useOutletContext<LayoutContext>();
const TZ = 'America/La_Paz';
const PROFILE_KEY = 'c360.profile';

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);
  const hhmm = now.toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: TZ });
  const date = now.toLocaleDateString('en-CA', { timeZone: TZ });
  return { hhmm, date };
}

export function Layout() {
  const { me, membership, hasModule, logout, selectCondominium } = useAuth();
  useRealtime(!!me);
  const { hhmm, date } = useClock();
  const { canSee } = useAccess();
  const { pathname } = useLocation();
  const isCorp = !!membership && CORP_ROLES.includes(membership.role);
  // Perfil del prototipo (#rsel): un usuario corporativo puede ver el panel como administrador local.
  const [profile, setProfile] = useState<'corp' | 'local'>(() => (localStorage.getItem(PROFILE_KEY) === 'local' ? 'local' : 'corp'));
  const corpView = isCorp && profile === 'corp';
  const changeProfile = (v: 'corp' | 'local') => {
    localStorage.setItem(PROFILE_KEY, v);
    setProfile(v);
  };

  return (
    <div className="app">
      <aside>
        <div className="brand">
          <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
            <rect width="34" height="34" rx="9" fill="#1b7a4b" />
            <path d="M19 5 9 19h7l-2 10 11-15h-7z" fill="#35d3e6" />
          </svg>
          <div>
            <b>CONDOMINIO 360</b>
            <small>ARQPLAN</small>
          </div>
        </div>
        <nav>
          {NAV.filter((n) => (!n.module || hasModule(n.module)) && (!n.corp || corpView) && canSee(n.to)).map((n) => (
            <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'on' : '')}>
              <i className="ni"><Icon name={n.icon} /></i>
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="side-foot">
          <b>{me?.fullName}</b>
          {membership ? LABELS.role[membership.role] : ''}
          <div>
            <button className="btn sm" onClick={() => void logout()}>
              Salir
            </button>
          </div>
        </div>
      </aside>
      {/* Contenido principal: fondo de la sección con velo claro y paneles de vidrio esmerilado. */}
      <div className="content" style={{ ['--section-bg' as string]: `url(${backgroundFor(pathname)})` }}>
        <div className="top">
          <label htmlFor="tsel">
            Organización
            <select
              id="tsel"
              value={membership?.condominiumId ?? ''}
              disabled={!me || me.memberships.length < 2 || (isCorp && !corpView)}
              onChange={(e) => selectCondominium(e.target.value)}
            >
              {me?.memberships.map((m) => (
                <option key={m.condominiumId} value={m.condominiumId}>
                  {m.condominiumName}
                </option>
              ))}
            </select>
          </label>
          {isCorp && (
            <label htmlFor="rsel">
              Perfil
              <select id="rsel" value={profile} onChange={(e) => changeProfile(e.target.value as 'corp' | 'local')}>
                <option value="corp">Administrador corporativo</option>
                <option value="local">Administrador local</option>
              </select>
            </label>
          )}
          <div className="clock">
            <div>
              <b>{hhmm}</b>
              <small>{date}</small>
            </div>
          </div>
        </div>
        <main>
          {membership ? <Outlet key={membership.condominiumId} context={{ corpView } satisfies LayoutContext} /> : <div className="panel">Tu usuario no tiene un condominio asignado.</div>}
        </main>
      </div>
    </div>
  );
}
