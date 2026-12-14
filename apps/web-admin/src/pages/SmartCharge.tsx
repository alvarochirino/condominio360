import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { formatBs, LABELS, whToKwh, type ConnectorStatus } from '@condominio360/shared';
import { api } from '../api';
import { Badge, Empty, ErrorBox, fmtDateTime, Modal, parseBs } from '../components/ui';

const TONE: Partial<Record<ConnectorStatus, 'ok' | 'warn' | 'err' | 'info'>> = {
  AVAILABLE: 'ok',
  CHARGING: 'info',
  PREPARING: 'info',
  RESERVED: 'warn',
  FAULTED: 'err',
};

const CHARGER_LABEL: Record<string, string> = {
  OFFLINE: 'Sin conexión',
  AVAILABLE: 'Disponible',
  OCCUPIED: 'En uso',
  FAULTED: 'Con falla',
  UNAVAILABLE: 'No disponible',
};
const SESSION_LABEL: Record<string, string> = {
  PENDING: 'Esperando vehículo',
  ACTIVE: 'Cargando',
  COMPLETED: 'Completada',
  FAILED: 'Fallida',
  CANCELLED: 'Cancelada',
};

export function SmartChargePage() {
  const qc = useQueryClient();
  const [newCharger, setNewCharger] = useState(false);
  const chargers = useQuery({ queryKey: ['chargers'], queryFn: api.smartcharge.chargers, refetchInterval: 30_000 });
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => api.smartcharge.sessions() });
  const tariff = useQuery({ queryKey: ['tariff'], queryFn: api.smartcharge.tariff, retry: false });
  const packs = useQuery({ queryKey: ['packs'], queryFn: api.smartcharge.packs });
  const command = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'RESET' | 'ENABLE' | 'DISABLE' }) => api.smartcharge.command(id, action),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['chargers'] }),
  });

  return (
    <div className="vgrid" style={{ gap: '1.2rem' }}>
      <div className="panel">
        <h2>Cargadores <button className="btn sm pri" onClick={() => setNewCharger(true)}>Registrar cargador</button></h2>
        <ErrorBox error={chargers.error ?? command.error} />
        {chargers.data?.length === 0 && <Empty>No hay cargadores registrados.</Empty>}
        <div className="grid2e">
          {chargers.data?.map((c) => (
            <div key={c.id} className="panel">
              <div className="acts" style={{ justifyContent: 'space-between' }}>
                <div>
                  <b>{c.name}</b>
                  <div className="mute">{c.chargePointId} · {c.location ?? 'sin ubicación'} · {c.maxPowerKw} kW</div>
                  <div className="mute">{[c.vendor, c.model].filter(Boolean).join(' ')} · último latido {fmtDateTime(c.lastHeartbeatAt)}</div>
                </div>
                <Badge tone={c.status === 'OFFLINE' || c.status === 'FAULTED' ? 'err' : c.status === 'AVAILABLE' ? 'ok' : 'info'}>{CHARGER_LABEL[c.status]}</Badge>
              </div>
              <div className="chgs" style={{ marginTop: 12 }}>
                {c.connectors.map((k) => (
                  <div className="chg" key={k.id}>
                    <b>#{k.connectorNumber} · {k.type}</b>
                    <span className="mute">{k.maxPowerKw} kW {k.parkingSpot ? `· ${k.parkingSpot}` : ''}</span>
                    <div><Badge tone={TONE[k.status]}>{LABELS.connectorStatus[k.status]}</Badge></div>
                  </div>
                ))}
              </div>
              <div className="acts" style={{ marginTop: '0.8rem' }}>
                <button className="btn sm" onClick={() => command.mutate({ id: c.id, action: 'RESET' })}>Reiniciar</button>
                <button className="btn sm" onClick={() => command.mutate({ id: c.id, action: 'DISABLE' })}>Deshabilitar</button>
                <button className="btn sm" onClick={() => command.mutate({ id: c.id, action: 'ENABLE' })}>Habilitar</button>
              </div>
            </div>
          ))}
        </div>
        <p className="mute">
          URL OCPP para configurar en cada cargador: <code>wss://ocpp.&lt;tu-dominio&gt;/ocpp/&lt;chargePointId&gt;</code> (OCPP 1.6J).
        </p>
      </div>

      <div className="panel">
        <h2>Sesiones de carga</h2>
        <ErrorBox error={sessions.error} />
        {sessions.data?.length === 0 && <Empty>Todavía no hay sesiones.</Empty>}
        <table>
          <thead><tr><th>Inicio</th><th>Cargador</th><th>Unidad</th><th>Estado</th><th>Cobro</th><th className="num">kWh</th><th className="num">Importe</th></tr></thead>
          <tbody>
            {sessions.data?.map((s) => (
              <tr key={s.id}>
                <td>{fmtDateTime(s.startedAt ?? s.createdAt)}</td>
                <td>{s.chargerName} #{s.connectorNumber}</td>
                <td>{s.unitCode ?? '—'}<div className="mute">{s.userName}</div></td>
                <td><Badge tone={s.status === 'COMPLETED' ? 'ok' : s.status === 'ACTIVE' ? 'info' : s.status === 'FAILED' ? 'err' : undefined}>{SESSION_LABEL[s.status]}</Badge>{s.soc !== null && s.status === 'ACTIVE' && <span className="mute"> {s.soc} %</span>}</td>
                <td>{s.billing === 'WALLET' ? 'Bolsa kWh' : s.billing === 'EXPENSAS' ? 'Expensas' : 'QR'}</td>
                <td className="num">{whToKwh(s.energyWh, 2)}</td>
                <td className="num">{formatBs(s.costCents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid2e">
        <TariffCard key={tariff.data?.id ?? 'sin-tarifa'} current={tariff.data ?? null} />
        <div className="panel">
          <h2>Packs prepagados</h2>
          <table>
            <tbody>
              {packs.data?.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.name}</b><div className="mute">{p.description}</div></td>
                  <td className="num">{whToKwh(p.energyWh, 0)} kWh</td>
                  <td className="num">{formatBs(p.priceCents)}</td>
                  <td>{p.validStartHour !== null ? `${p.validStartHour}–${p.validEndHour} h` : 'Todo el día'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mute">Precios de ejemplo: aprobalos según la tarifa vigente de la distribuidora y el reglamento interno.</p>
        </div>
      </div>
      {newCharger && <NewCharger onClose={() => setNewCharger(false)} onDone={() => { setNewCharger(false); void qc.invalidateQueries({ queryKey: ['chargers'] }); }} />}
    </div>
  );
}

function TariffCard({ current }: { current: { name: string; centsPerKwh: number; solarCentsPerKwh: number | null; solarStartHour: number | null; solarEndHour: number | null } | null }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    price: current ? (current.centsPerKwh / 100).toFixed(2) : '1.80',
    solar: current?.solarCentsPerKwh ? (current.solarCentsPerKwh / 100).toFixed(2) : '',
    from: String(current?.solarStartHour ?? 10),
    to: String(current?.solarEndHour ?? 15),
  });
  const save = useMutation({
    mutationFn: () =>
      api.smartcharge.updateTariff({
        name: 'Tarifa general',
        centsPerKwh: parseBs(f.price),
        solarCentsPerKwh: f.solar ? parseBs(f.solar) : null,
        solarStartHour: f.solar ? Number(f.from) : null,
        solarEndHour: f.solar ? Number(f.to) : null,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tariff'] }),
  });
  return (
    <form className="panel fstack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
      <h2>Tarifa de carga</h2>
      {current && <p className="mute">Vigente: {formatBs(current.centsPerKwh)}/kWh{current.solarCentsPerKwh ? ` · solar ${formatBs(current.solarCentsPerKwh)}/kWh de ${current.solarStartHour} a ${current.solarEndHour} h` : ''}</p>}
      <div className="form">
        <label>Bs por kWh<input value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} /></label>
        <label>Bs/kWh horario solar<input value={f.solar} onChange={(e) => setF({ ...f, solar: e.target.value })} placeholder="opcional" /></label>
        <label>Desde (h)<input type="number" min={0} max={23} value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} /></label>
        <label>Hasta (h)<input type="number" min={1} max={24} value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
      </div>
      <ErrorBox error={save.error} />
      <div><button className="btn pri" disabled={save.isPending}>Guardar nueva tarifa</button></div>
    </form>
  );
}

function NewCharger({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ name: '', chargePointId: '', location: '', maxPowerKw: '7.4', connectors: '2', type: 'TYPE2', authPassword: '' });
  const m = useMutation({
    mutationFn: () =>
      api.smartcharge.createCharger({
        name: f.name,
        chargePointId: f.chargePointId,
        location: f.location || undefined,
        maxPowerKw: Number(f.maxPowerKw),
        authPassword: f.authPassword || undefined,
        connectors: Array.from({ length: Number(f.connectors) }, (_, i) => ({
          connectorNumber: i + 1,
          type: f.type,
          maxPowerKw: Number(f.maxPowerKw) / (f.type === 'TYPE2' ? Number(f.connectors) : 1),
        })),
      }),
    onSuccess: onDone,
  });
  return (
    <Modal title="Registrar cargador" onClose={onClose}>
      <form className="fstack" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
        <div className="form">
          <label>Nombre<input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label>Identificador OCPP<input required pattern="[A-Za-z0-9_-]{3,48}" value={f.chargePointId} onChange={(e) => setF({ ...f, chargePointId: e.target.value })} /></label>
          <label>Ubicación<input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} /></label>
          <label>Potencia total (kW)<input type="number" step="0.1" value={f.maxPowerKw} onChange={(e) => setF({ ...f, maxPowerKw: e.target.value })} /></label>
          <label>Conectores<input type="number" min={1} max={4} value={f.connectors} onChange={(e) => setF({ ...f, connectors: e.target.value })} /></label>
          <label>Tipo
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value })}>
              <option value="TYPE2">Tipo 2 (AC)</option>
              <option value="CCS2">CCS2 (DC)</option>
              <option value="GBT_AC">GB/T AC</option>
              <option value="GBT_DC">GB/T DC</option>
              <option value="SCHUKO">Schuko (motos)</option>
            </select>
          </label>
        </div>
        <label>Contraseña OCPP (Basic Auth, recomendado)<input value={f.authPassword} onChange={(e) => setF({ ...f, authPassword: e.target.value })} /></label>
        <ErrorBox error={m.error} />
        <button className="btn pri" disabled={m.isPending}>Registrar</button>
      </form>
    </Modal>
  );
}
