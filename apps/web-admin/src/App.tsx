import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { Layout } from './components/Layout';
import { AccessPage } from './pages/Access';
import { AnnouncementsPage } from './pages/Announcements';
import { ControlRoomPage } from './pages/ControlRoom';
import { FinancePage } from './pages/Finance';
import { LoginPage } from './pages/Login';
import { MaintenancePage } from './pages/Maintenance';
import { ParcelsPage } from './pages/Parcels';
import { ReservationsPage } from './pages/Reservations';
import { SettingsPage } from './pages/Settings';
import { SmartChargePage } from './pages/SmartCharge';
import { UnitsPage } from './pages/Units';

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
        <Route path="accesos" element={<div className="vgrid"><AccessPage /><ParcelsPage /></div>} />
        <Route path="paqueteria" element={<Navigate to="/accesos" replace />} />
        <Route path="mantenimiento" element={<MaintenancePage />} />
        <Route path="publicaciones" element={<AnnouncementsPage />} />
        {hasModule('SMART_CHARGE') && <Route path="smart-charge" element={<SmartChargePage />} />}
        <Route path="configuracion" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
