import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { Layout } from './components/Layout';
import { AccessPage } from './pages/Access';
import { AnalyticsPage } from './pages/Analytics';
import { EnergyPage } from './pages/Energy';
import { PlatformPage } from './pages/Platform';
import { AnnouncementsPage } from './pages/Announcements';
import { ControlRoomPage } from './pages/ControlRoom';
import { FinancePage } from './pages/Finance';
import { LoginPage } from './pages/Login';
import { MaintenancePage } from './pages/Maintenance';
import { ReservationsPage } from './pages/Reservations';
import { SettingsPage } from './pages/Settings';
import { SmartChargePage } from './pages/SmartCharge';
import { UnitsPage } from './pages/Units';
import { PetsPage } from './pages/Pets';
import { useAccess } from './lib/access';

export function App() {
  const { me, loading, hasModule } = useAuth();
  const { canSee } = useAccess();
  // Cada perfil sólo tiene las rutas que le corresponden (ver lib/access.ts); el resto vuelve al inicio.
  const ok = (path: string, module?: string) => canSee(path) && (!module || hasModule(module));
  if (loading) return <div className="empty">Cargando…</div>;
  if (!me) {
    return (
      <Routes>
        <Route path="*" element={<LoginPage />} />
      </Routes>
    );
  }
  return (
    <Routes>
      <Route path="/login" element={<Navigate to="/" replace />} />
      <Route element={<Layout />}>
        <Route index element={<ControlRoomPage />} />
        {ok('/unidades') && <Route path="unidades" element={<UnitsPage />} />}
        {ok('/finanzas') && <Route path="finanzas" element={<FinancePage />} />}
        {ok('/reservas') && <Route path="reservas" element={<ReservationsPage />} />}
        {ok('/accesos') && <Route path="accesos" element={<AccessPage />} />}
        {ok('/accesos') && <Route path="paqueteria" element={<Navigate to="/accesos" replace />} />}
        {ok('/mantenimiento') && <Route path="mantenimiento" element={<MaintenancePage />} />}
        {ok('/publicaciones') && <Route path="publicaciones" element={<AnnouncementsPage />} />}
        {ok('/smart-charge', 'SMART_CHARGE') && <Route path="smart-charge" element={<SmartChargePage />} />}
        {ok('/energia', 'SMART_ENERGY') && <Route path="energia" element={<EnergyPage />} />}
        {ok('/indicadores', 'ANALYTICS') && <Route path="indicadores" element={<AnalyticsPage />} />}
        {ok('/mascotas', 'PETS') && <Route path="mascotas" element={<PetsPage />} />}
        {ok('/plataforma') && <Route path="plataforma" element={<PlatformPage />} />}
        {ok('/configuracion') && <Route path="configuracion" element={<SettingsPage />} />}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
