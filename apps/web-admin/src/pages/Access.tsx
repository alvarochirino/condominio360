import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LABELS, type AccessPass, type AccessPassKind } from '@condominio360/shared';
import { api } from '../api';
import { QrSvg } from '../components/QrSvg';
import { ErrorBox, useToast } from '../components/ui';
import { SecurityPanel } from './Community';
import { hhmm, localDate } from '../lib/format';
import { unitLabel } from '../lib/units';

const TY = LABELS.accessPassKind;
const STATE = { autorizada: 'Autorizada', dentro: 'Dentro', salio: 'Salió' } as const;
const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error');

/**
 * Accesos, visitas y paquetería: `V.accesos` de docs/prototipos/admin-v0.1.html (vista unificada).
 * QR temporal = pase de acceso real (POST /access/passes); ingreso y salida se registran con POST /access/validate.
 */
export function AccessPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.units.list() });
  const visits = useQuery({ queryKey: ['access', 'visits'], queryFn: api.access.visits, refetchInterval: 20_000 });
  const parcels = useQuery({ queryKey: ['parcels'], queryFn: () => api.parcels.list(), refetchInterval: 20_000 });
  const firstUnit = units.data?.[0]?.id ?? '';

  // Autorizar ingreso (fVis)
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AccessPassKind>('VISIT');
  const [vUnit, setVUnit] = useState('');
  const [plate, setPlate] = useState('');
  const [valid, setValid] = useState('6');
  const [last, setLast] = useState<{ pass: AccessPass; hours: number } | null>(null);
  // Recepción de paquetes (fPkg)
  const [kUnit, setKUnit] = useState('');
  const [desc, setDesc] = useState('');
  useEffect(() => {
    if (firstUnit) {
      setVUnit((v) => v || firstUnit);
      setKUnit((v) => v || firstUnit);
    }
  }, [firstUnit]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['access'] });
    void qc.invalidateQueries({ queryKey: ['parcels'] });
    void qc.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const createPass = useMutation({
    mutationFn: () => {
      const now = Date.now();
      return api.access.createPass({
        unitId: vUnit,
        kind,
        visitorName: name.trim(),
        vehiclePlate: plate.trim().toUpperCase() || undefined,
        validFrom: new Date(now).toISOString(),
        validUntil: new Date(now + Number(valid) * 3_600_000).toISOString(),
        maxUses: 1,
      });
    },
    onSuccess: (pass) => {
      setLast({ pass, hours: Number(valid) });
      setName('');
      setPlate('');
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const move = useMutation({
    mutationFn: ({ code, dir }: { code: string; dir: 'IN' | 'OUT' }) => api.access.validate(code, dir),
    onSuccess: (r) => {
      if (!r.valid) toast(r.message);
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const createPkg = useMutation({
    mutationFn: () => api.parcels.create({ unitId: kUnit, description: desc.trim() }),
    onSuccess: (p) => {
      toast(`Notificación enviada a ${p.unitCode}.`);
      setDesc('');
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const deliver = useMutation({
    mutationFn: (id: string) => api.parcels.deliver(id),
    onSuccess: refresh,
    onError: (e) => toast(errMsg(e)),
  });

  const onVis = (e: FormEvent) => {
    e.preventDefault();
    if (name.trim() && vUnit) createPass.mutate();
  };
  const onPkg = (e: FormEvent) => {
    e.preventDefault();
    if (desc.trim() && kUnit) createPkg.mutate();
  };

  const today = localDate();
  const pkgs = (parcels.data ?? []).filter((p) => p.status === 'RECEIVED' || localDate(new Date(p.receivedAt)) === today);
  const inside = (visits.data ?? []).filter((v) => v.state === 'dentro').length;
  const waiting = (parcels.data ?? []).filter((p) => p.status === 'RECEIVED').length;
  const unitOpts = units.data?.map((u) => (
    <option key={u.id} value={u.id}>
      {unitLabel(u)}
    </option>
  ));

  return (
    <>
      <header className="vh">
        <div>
          <h1>Accesos, visitas y paquetería</h1>
          <p className="sub">
            {inside} personas dentro · {waiting} paquetes por entregar
          </p>
        </div>
      </header>
      <ErrorBox error={units.error ?? visits.error ?? parcels.error} />
      <div className="grid2e">
        <section className="panel">
          <div className="ph">
            <h2>Autorizar ingreso con QR temporal</h2>
          </div>
          <form id="fVis" className="form" onSubmit={onVis}>
            <label htmlFor="vN">
              Nombre del visitante
              <input id="vN" name="name" required placeholder="Nombre y apellido" value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <label htmlFor="vT">
              Tipo
              <select id="vT" name="type" value={kind} onChange={(e) => setKind(e.target.value as AccessPassKind)}>
                {(Object.keys(TY) as AccessPassKind[]).map((k) => (
                  <option key={k} value={k}>
                    {TY[k]}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="vU">
              Unidad que autoriza
              <select id="vU" name="unit" value={vUnit} onChange={(e) => setVUnit(e.target.value)}>
                {unitOpts}
              </select>
            </label>
            <label htmlFor="vP">
              Placa (opcional)
              <input id="vP" name="plate" placeholder="1234ABC" value={plate} onChange={(e) => setPlate(e.target.value)} />
            </label>
            <label htmlFor="vH">
              Vigencia
              <select id="vH" name="valid" value={valid} onChange={(e) => setValid(e.target.value)}>
                <option value="2">2 horas</option>
                <option value="6">6 horas</option>
                <option value="24">24 horas</option>
              </select>
            </label>
            <button className="btn pri" type="submit" disabled={createPass.isPending}>
              Generar QR
            </button>
          </form>
          {last && (
            <div className="qr">
              <QrSvg token={last.pass.code} />
              <div>
                <h3>{last.pass.visitorName}</h3>
                <p className="sub">
                  {TY[last.pass.kind]} · {last.pass.unitCode} · válido {last.hours} h desde {hhmm(last.pass.validFrom)}
                </p>
                <p className="mute">
                  Código {last.pass.code}. QR simulado: en producción lo valida el controlador local de portería, que registra la apertura y admite apertura manual de contingencia.
                </p>
              </div>
            </div>
          )}
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Recepción de paquetes</h2>
          </div>
          <form id="fPkg" className="form" onSubmit={onPkg}>
            <label htmlFor="kU">
              Unidad destinataria
              <select id="kU" name="unit" value={kUnit} onChange={(e) => setKUnit(e.target.value)}>
                {unitOpts}
              </select>
            </label>
            <label htmlFor="kD">
              Descripción
              <input id="kD" name="desc" required placeholder="Caja pequeña · Courier" value={desc} onChange={(e) => setDesc(e.target.value)} />
            </label>
            <button className="btn pri" type="submit" disabled={createPkg.isPending}>
              Registrar y notificar
            </button>
          </form>
          <div className="scroll" style={{ marginTop: 12 }}>
            <table className="stack">
              <thead>
                <tr>
                  <th>Hora</th>
                  <th>Unidad</th>
                  <th>Paquete</th>
                  <th>Estado</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {pkgs.map((p) => (
                  <tr key={p.id}>
                    <td>{hhmm(p.receivedAt)}</td>
                    <td>{p.unitCode}</td>
                    <td>{p.description}</td>
                    <td>
                      <span className={`chip ${p.status === 'DELIVERED' ? 'ok' : 'pendiente'}`}>{p.status === 'DELIVERED' ? 'Entregado' : 'En portería'}</span>
                    </td>
                    <td>
                      {p.status === 'RECEIVED' && (
                        <button className="btn sm" onClick={() => deliver.mutate(p.id)} disabled={deliver.isPending}>
                          Entregar
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
      <section className="panel">
        <div className="ph">
          <h2>Registro de visitas</h2>
        </div>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Desde</th>
                <th>Visitante</th>
                <th>Tipo</th>
                <th>Unidad</th>
                <th>Placa</th>
                <th>Código</th>
                <th>Estado</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {visits.data?.map((v) => (
                <tr key={v.id}>
                  <td>{hhmm(v.since)}</td>
                  <td>{v.visitorName}</td>
                  <td>{TY[v.kind]}</td>
                  <td>{v.unitCode}</td>
                  <td>{v.vehiclePlate || '–'}</td>
                  <td>{v.code}</td>
                  <td>
                    <span className={`chip ${v.state}`}>{STATE[v.state]}</span>
                  </td>
                  <td>
                    {v.state === 'autorizada' ? (
                      <button className="btn sm" onClick={() => move.mutate({ code: v.code, dir: 'IN' })} disabled={move.isPending}>
                        Registrar ingreso
                      </button>
                    ) : v.state === 'dentro' ? (
                      <button className="btn sm" onClick={() => move.mutate({ code: v.code, dir: 'OUT' })} disabled={move.isPending}>
                        Registrar salida
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <SecurityPanel />
    </>
  );
}
