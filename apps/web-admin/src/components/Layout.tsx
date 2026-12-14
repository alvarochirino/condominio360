import { NavLink, Outlet } from 'react-router-dom';
import {
  Building2,
  CalendarDays,
  Cog,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Package,
  QrCode,
  Wallet,
  Wrench,
  Zap,
} from 'lucide-react';
import { LABELS } from '@condominio360/shared';
import { useAuth } from '../auth';
import { useRealtime } from '../realtime';

const core = [
  { to: '/', label: 'Tablero', icon: LayoutDashboard, end: true },
  { to: '/unidades', label: 'Unidades', icon: Building2 },
  { to: '/finanzas', label: 'Finanzas', icon: Wallet },
  { to: '/reservas', label: 'Reservas', icon: CalendarDays },
  { to: '/accesos', label: 'Accesos', icon: QrCode },
  { to: '/paqueteria', label: 'Paquetería', icon: Package },
  { to: '/mantenimiento', label: 'Mantenimiento', icon: Wrench },
  { to: '/publicaciones', label: 'Publicaciones', icon: Megaphone },
];

export function Layout() {
  const { me, membership, hasModule, logout, selectCondominium } = useAuth();
  useRealtime(!!me);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <img src="/favicon.svg" alt="" />
          <div>
            <b>CONDOMINIO 360</b>
            <small>Administración</small>
          </div>
        </div>
        <div className="nav-section">Condominio</div>
        {core.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="nav-link">
            <Icon size={18} /> {label}
          </NavLink>
        ))}
        {hasModule('SMART_CHARGE') && (
          <>
            <div className="nav-section">Módulo extra</div>
            <NavLink to="/smart-charge" className="nav-link ev">
              <Zap size={18} /> SMART CHARGE
            </NavLink>
          </>
        )}
        <div className="nav-section">Sistema</div>
        <NavLink to="/configuracion" className="nav-link">
          <Cog size={18} /> Configuración
        </NavLink>
        <div className="sidebar-footer">
          <div>{me?.fullName}</div>
          <div style={{ opacity: 0.7 }}>{membership ? LABELS.role[membership.role] : ''}</div>
          <button className="secondary small" style={{ marginTop: 8, color: 'white', borderColor: 'rgba(255,255,255,.4)' }} onClick={() => void logout()}>
            <LogOut size={14} /> Salir
          </button>
        </div>
      </aside>
      <main className="main">
        <div className="topbar">
          <div>
            <div className="muted">{membership?.organizationName}</div>
            <h1>{membership?.condominiumName ?? 'Sin condominio asignado'}</h1>
          </div>
          {me && me.memberships.length > 1 && (
            <select value={membership?.condominiumId} onChange={(e) => selectCondominium(e.target.value)} aria-label="Condominio activo">
              {me.memberships.map((m) => (
                <option key={m.condominiumId} value={m.condominiumId}>
                  {m.condominiumName}
                </option>
              ))}
            </select>
          )}
        </div>
        {membership ? <Outlet key={membership.condominiumId} /> : <div className="card">Tu usuario no tiene un condominio asignado.</div>}
      </main>
    </div>
  );
}
