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

export function App() {
  const { me, loading, hasModule } = useAuth();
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
        <Route path="unidades" element={<UnitsPage />} />
        <Route path="finanzas" element={<FinancePage />} />
        <Route path="reservas" element={<ReservationsPage />} />
        <Route path="accesos" element={<AccessPage />} />
        <Route path="paqueteria" element={<Navigate to="/accesos" replace />} />
        <Route path="mantenimiento" element={<MaintenancePage />} />
        <Route path="publicaciones" element={<AnnouncementsPage />} />
        {hasModule('SMART_CHARGE') && <Route path="smart-charge" element={<SmartChargePage />} />}
        {hasModule('SMART_ENERGY') && <Route path="energia" element={<EnergyPage />} />}
        {hasModule('ANALYTICS') && <Route path="indicadores" element={<AnalyticsPage />} />}
        {hasModule('PETS') && <Route path="mascotas" element={<PetsPage />} />}
        <Route path="plataforma" element={<PlatformPage />} />
        <Route path="configuracion" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
