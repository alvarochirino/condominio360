import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ALL_MODULES, type ModuleKey, type PlatformCondominium } from '@condominio360/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { Navigate } from 'react-router-dom';
import { useLayout } from '../components/Layout';
import { Chip, ErrorBox, useToast } from '../components/ui';
import { errMsg } from '../lib/errors';
import { hhmm, localDate } from '../lib/format';

/** Hoja de ruta del prototipo (textos y estados tal cual). */
const ROADMAP: [string, string, 'Prototipo' | 'Simulador' | 'Pendiente' | 'Parcial'][] = [
  ['Fase 1', 'SMART COMMUNITY: unidades, expensas, pagos, reservas, visitas', 'Prototipo'],
  ['Fase 2', 'SMART EV: cargadores, sesiones, tarifas, cobro a unidad', 'Prototipo'],
  ['Fase 3', 'SMART ENERGY: FV, BESS, medición y gestión de potencia', 'Simulador'],
  ['Fase 4', 'SMART ACCESS y FACILITY: controladores, activos, OT', 'Prototipo'],
  ['Fase 5', 'SMART SERVICES: marketplace de proveedores', 'Pendiente'],
  ['Fase 6', 'SMART ANALYTICS: predicción e inteligencia energética', 'Parcial'],
];

const at = (iso: string) => `${localDate(new Date(iso))} ${hhmm(iso)}`;

/**
 * Plataforma multicondominio: `V.plataforma` de docs/prototipos/admin-v0.1.html (sólo perfil corporativo).
 * Módulos contratados por condominio (PUT /platform/condominiums/:id/modules/:key) y auditoría (GET /platform/audit).
 */
export function PlatformPage() {
  const { corpView } = useLayout();
  return corpView ? <Platform /> : <Navigate to="/" replace />;
}

function Platform() {
  const qc = useQueryClient();
  const toast = useToast();
  const { refreshMe } = useAuth();
  const list = useQuery({ queryKey: ['platform', 'condominiums'], queryFn: api.platform.condominiums });
  const audit = useQuery({ queryKey: ['platform', 'audit'], queryFn: () => api.platform.audit({ limit: 25 }), refetchInterval: 30_000 });
  const toggle = useMutation({
    mutationFn: ({ id, key, enabled }: { id: string; key: ModuleKey; enabled: boolean }) => api.platform.setModule(id, key, enabled),
    onSuccess: (row) => {
      qc.setQueryData<PlatformCondominium[]>(['platform', 'condominiums'], (old) => old?.map((x) => (x.id === row.id ? row : x)));
      void qc.invalidateQueries({ queryKey: ['platform', 'audit'] });
      void refreshMe();
    },
    onError: (e) => toast(errMsg(e)),
  });

  return (
    <>
      <header className="vh">
        <div>
          <h1>Plataforma multicondominio</h1>
          <p className="sub">Una instalación, datos aislados por organización, módulos contratables por separado y auditoría de cada acción.</p>
        </div>
      </header>
      <ErrorBox error={list.error ?? audit.error} />
      <section className="panel">
        <div className="ph">
          <h2>Organizaciones y módulos contratados</h2>
        </div>
        <div className="scroll">
          <table>
            <thead>
              <tr>
                <th>Organización</th>
                <th>Paquete</th>
                {ALL_MODULES.map((m) => (
                  <th key={m.key}>{m.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.data?.map((t) => (
                <tr key={t.id}>
                  <td>
                    <b>{t.name}</b>
                    <br />
                    <span className="mute">
                      {t.address ?? ''} · {t.units} unidades
                    </span>
                  </td>
                  <td>{t.package}</td>
                  {ALL_MODULES.map((m) => {
                    const noInfra = (m.key === 'SMART_ENERGY' && !t.infra.solar) || (m.key === 'SMART_CHARGE' && !t.infra.chargers);
                    return (
                      <td key={m.key}>
                        <input
                          type="checkbox"
                          aria-label={`${m.label} en ${t.shortName}`}
                          checked={!!t.modules[m.key]}
                          disabled={noInfra || toggle.isPending}
                          title={noInfra ? 'Sin infraestructura instalada' : undefined}
                          onChange={(e) => toggle.mutate({ id: t.id, key: m.key, enabled: e.target.checked })}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="note">
          El perfil “Administrador local” solo ve su organización y no accede a esta pantalla. Paquetes: SMART COMMUNITY, SMART ENERGY, SMART EV y SMART COMPLETE.
        </p>
      </section>
      <div className="grid2e">
        <section className="panel">
          <div className="ph">
            <h2>Hoja de ruta</h2>
          </div>
          {ROADMAP.map(([f, txt, st]) => (
            <div key={f} className="phase">
              <b>{f}</b>
              <span>{txt}</span>
              <Chip kind={st === 'Pendiente' ? 'pendiente' : st === 'Parcial' ? 'proximo' : 'ok'}>{st}</Chip>
            </div>
          ))}
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Auditoría</h2>
            <span className="tag">{audit.data?.total ?? 0} registros</span>
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>Momento</th>
                  <th>Usuario</th>
                  <th>Organización</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {audit.data?.items.length ? (
                  audit.data.items.map((a) => (
                    <tr key={a.id}>
                      <td>{at(a.at)}</td>
                      <td>{a.userName}</td>
                      <td>{a.condominiumName}</td>
                      <td>{a.action}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={4} className="empty">Todavía no hay acciones registradas en esta sesión.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
