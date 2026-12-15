import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, LABELS, type Role } from '@condominio360/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, ErrorBox, parseBs } from '../components/ui';
import { GateAndServicesPanel } from './Community';

const MODULE_INFO: Record<string, { name: string; desc: string }> = {
  CORE: { name: 'Núcleo condominio', desc: 'Unidades, finanzas, reservas, accesos, paquetería, mantenimiento.' },
  SMART_CHARGE: { name: 'SMART CHARGE', desc: 'Cargadores EV, reservas de carga, packs de kWh y cobro integrado.' },
  SMART_ENERGY: { name: 'SMART ENERGY', desc: 'Fotovoltaica, BESS y gestión de potencia (EMS con proveedor simulado).' },
  COMMUNITY: { name: 'Comunidad', desc: 'Copropietarios, áreas comunes y publicaciones.' },
  PAY: { name: 'Pagos', desc: 'Expensas, pagos y estados de cuenta.' },
  ACCESS: { name: 'Accesos', desc: 'Visitas con QR y paquetería.' },
  FACILITY: { name: 'Mantenimiento', desc: 'Activos y órdenes de trabajo.' },
  ANALYTICS: { name: 'Indicadores', desc: 'Indicadores de administración, energía, movilidad y operaciones.' },
};

export function SettingsPage() {
  const qc = useQueryClient();
  const { refreshMe } = useAuth();
  const condo = useQuery({ queryKey: ['condominium'], queryFn: api.condominiums.current });
  const users = useQuery({ queryKey: ['users'], queryFn: () => api.request<{ id: string; fullName: string; email: string; role: Role; active: boolean }[]>('GET', '/users') });
  const [s, setS] = useState({ budget: '', dueDay: '10', lateFee: '0', graceDays: '5', autoEmit: false });

  useEffect(() => {
    if (condo.data) {
      const x = condo.data.settings;
      setS({
        budget: (x.monthlyBudgetCents / 100).toFixed(2),
        dueDay: String(x.dueDay),
        lateFee: String(x.lateFeePercent),
        graceDays: String(x.graceDays),
        autoEmit: x.autoEmitExpensas,
      });
    }
  }, [condo.data]);

  const saveSettings = useMutation({
    mutationFn: () =>
      api.condominiums.updateSettings({
        monthlyBudgetCents: parseBs(s.budget),
        dueDay: Number(s.dueDay),
        lateFeePercent: Number(s.lateFee),
        graceDays: Number(s.graceDays),
        autoEmitExpensas: s.autoEmit,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['condominium'] }),
  });
  const toggleModule = useMutation({
    mutationFn: ({ key, enabled }: { key: string; enabled: boolean }) => api.condominiums.setModule(key, enabled),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['condominium'] });
      await refreshMe();
    },
  });

  const [nu, setNu] = useState({ fullName: '', email: '', role: 'GUARDIA' as Role });
  const [temp, setTemp] = useState<string | null>(null);
  const addUser = useMutation({
    mutationFn: () => api.request<{ temporaryPassword?: string }>('POST', '/users', nu),
    onSuccess: (r) => {
      setTemp(r.temporaryPassword ?? null);
      void qc.invalidateQueries({ queryKey: ['users'] });
    },
  });

  return (
    <>
    <div className="grid2e">
      <div className="panel">
        <h2>Módulos del condominio</h2>
        <ErrorBox error={toggleModule.error} />
        {condo.data?.modules.map((m) => (
          <div key={m.key} className="acts" style={{ justifyContent: 'space-between', padding: '0.6rem 0', borderBottom: '1px solid var(--line)' }}>
            <div>
              <b>{MODULE_INFO[m.key]?.name ?? m.key}</b>
              <div className="mute">{MODULE_INFO[m.key]?.desc}</div>
            </div>
            {m.key === 'CORE' ? (
              <Badge tone="ok">Siempre activo</Badge>
            ) : (
              <button className={m.enabled ? 'btn sm' : 'btn sm pri'} onClick={() => toggleModule.mutate({ key: m.key, enabled: !m.enabled })}>
                {m.enabled ? 'Desactivar' : 'Activar'}
              </button>
            )}
          </div>
        ))}
      </div>

      <form className="panel fstack" onSubmit={(e) => { e.preventDefault(); saveSettings.mutate(); }}>
        <h2>Expensas y mora</h2>
        <div className="form">
          <label>Presupuesto mensual (Bs)<input value={s.budget} onChange={(e) => setS({ ...s, budget: e.target.value })} /></label>
          <label>Día de vencimiento<input type="number" min={1} max={28} value={s.dueDay} onChange={(e) => setS({ ...s, dueDay: e.target.value })} /></label>
          <label>Recargo por mora (%)<input type="number" step="0.1" min={0} value={s.lateFee} onChange={(e) => setS({ ...s, lateFee: e.target.value })} /></label>
          <label>Días de gracia<input type="number" min={0} value={s.graceDays} onChange={(e) => setS({ ...s, graceDays: e.target.value })} /></label>
        </div>
        <label style={{ display: 'flex', gap: 8 }}>
          <input type="checkbox" style={{ width: 'auto' }} checked={s.autoEmit} onChange={(e) => setS({ ...s, autoEmit: e.target.checked })} />
          Emitir expensas automáticamente el día 1 de cada mes
        </label>
        {condo.data && <p className="mute">Presupuesto vigente: {formatBs(condo.data.settings.monthlyBudgetCents)}. El recargo por mora debe definirse según el reglamento interno.</p>}
        <ErrorBox error={saveSettings.error} />
        <div><button className="btn pri" disabled={saveSettings.isPending}>Guardar</button></div>
      </form>

      <div className="panel">
        <h2>Usuarios y roles</h2>
        <table>
          <tbody>
            {users.data?.map((u) => (
              <tr key={u.id + u.role}>
                <td><b>{u.fullName}</b><div className="mute">{u.email}</div></td>
                <td><Badge tone={u.active ? 'ok' : undefined}>{LABELS.role[u.role]}</Badge></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {condo.data?.modules.some((m) => m.key === 'SMART_CHARGE' && m.enabled) && <ChargingRules />}

      <form className="panel fstack" onSubmit={(e) => { e.preventDefault(); addUser.mutate(); }}>
        <h2>Agregar personal</h2>
        <div className="form">
          <label>Nombre<input required value={nu.fullName} onChange={(e) => setNu({ ...nu, fullName: e.target.value })} /></label>
          <label>Correo<input required type="email" value={nu.email} onChange={(e) => setNu({ ...nu, email: e.target.value })} /></label>
          <label>Rol
            <select value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value as Role })}>
              {(['ADMINISTRADOR', 'CONTADOR', 'GUARDIA', 'TECNICO'] as Role[]).map((r) => <option key={r} value={r}>{LABELS.role[r]}</option>)}
            </select>
          </label>
        </div>
        <ErrorBox error={addUser.error} />
        {temp && <div className="panel">Contraseña temporal: <b>{temp}</b></div>}
        <div><button className="btn pri" disabled={addUser.isPending}>Agregar</button></div>
      </form>
    </div>
    <GateAndServicesPanel />
    </>
  );
}

/**
 * Políticas de uso de SMART CHARGE que el formulario de Movilidad eléctrica no muestra
 * (ahí quedan tarifa, límite y asignación, idénticos al prototipo).
 */
function ChargingRules() {
  const qc = useQueryClient();
  const policy = useQuery({ queryKey: ['charging-policy'], queryFn: api.smartcharge.policy, retry: false });
  const [f, setF] = useState({ maxMin: '', grace: '15', idleFee: '0', idleGrace: '15', perUnit: '1' });
  useEffect(() => {
    const p = policy.data;
    if (p)
      setF({
        maxMin: p.maxSessionMinutes == null ? '' : String(p.maxSessionMinutes),
        grace: String(p.reservationGraceMinutes),
        idleFee: (p.idleFeeCentsPerHour / 100).toFixed(2),
        idleGrace: String(p.idleGraceMinutes),
        perUnit: String(p.maxActiveSessionsPerUnit),
      });
  }, [policy.data]);
  const save = useMutation({
    mutationFn: () =>
      api.smartcharge.updatePolicy({
        maxSessionMinutes: f.maxMin ? Number(f.maxMin) : null,
        reservationGraceMinutes: Number(f.grace),
        idleFeeCentsPerHour: parseBs(f.idleFee),
        idleGraceMinutes: Number(f.idleGrace),
        maxActiveSessionsPerUnit: Number(f.perUnit),
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['charging-policy'] }),
  });
  if (policy.isError) return null; // SMART CHARGE no activo o sin permiso.
  return (
    <form className="panel fstack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <h2>Políticas de carga EV</h2>
      <div className="form">
        <label>Duración máxima de una carga (min)<input type="number" min={15} max={2880} placeholder="Sin límite" value={f.maxMin} onChange={(e) => setF({ ...f, maxMin: e.target.value })} /></label>
        <label>Tolerancia de reserva (min)<input type="number" min={0} max={240} value={f.grace} onChange={(e) => setF({ ...f, grace: e.target.value })} /></label>
        <label>Tarifa por ocupación después de terminar (Bs/h)<input type="number" min={0} step="0.5" value={f.idleFee} onChange={(e) => setF({ ...f, idleFee: e.target.value })} /></label>
        <label>Gracia antes de cobrar ocupación (min)<input type="number" min={0} max={240} value={f.idleGrace} onChange={(e) => setF({ ...f, idleGrace: e.target.value })} /></label>
        <label>Máximo de sesiones simultáneas por unidad<input type="number" min={1} max={10} value={f.perUnit} onChange={(e) => setF({ ...f, perUnit: e.target.value })} /></label>
      </div>
      <p className="mute">Al superar la duración máxima la carga se detiene. Las reservas vencen pasada la tolerancia. La ocupación se cobra a la unidad cuando el conector se libera. Valores de ejemplo, configurables según el reglamento interno.</p>
      <ErrorBox error={save.error} />
      <div><button className="btn pri" disabled={save.isPending || !policy.data}>Guardar</button></div>
    </form>
  );
}
