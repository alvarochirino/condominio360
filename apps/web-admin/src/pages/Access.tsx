import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { LABELS, type AccessPass, type AccessPassKind, type Parcel } from '@condominio360/shared';
import { api } from '../api';
import { QrSvg } from '../components/QrSvg';
import { ErrorBox, Modal, useToast } from '../components/ui';
import { ParcelOptionsPanel, useCanManage } from './Extensions9';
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
  const options = useQuery({ queryKey: ['parcel-options'], queryFn: () => api.parcels.options() });
  const canManage = useCanManage();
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
  const [kOpt, setKOpt] = useState('');
  const [kEmp, setKEmp] = useState('');
  const [kEmpText, setKEmpText] = useState('');
  const [kPhoto, setKPhoto] = useState<File | null>(null);
  const [kFileKey, setKFileKey] = useState(0);
  const [viewPkg, setViewPkg] = useState<Parcel | null>(null);
  const descOpts = (options.data ?? []).filter((o) => o.kind === 'DESCRIPCION');
  const empOpts = (options.data ?? []).filter((o) => o.kind === 'EMPRESA');
  const descOpt = descOpts.find((o) => o.id === kOpt);
  const empOpt = empOpts.find((o) => o.id === kEmp);
  const descFree = !descOpts.length || !!descOpt?.freeText;
  const empFree = !!empOpt?.freeText;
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
    mutationFn: async () => {
      let photoFileId: string | undefined;
      if (kPhoto) {
        const form = new FormData();
        form.append('file', kPhoto);
        photoFileId = (await api.files.upload(form)).id;
      }
      return api.parcels.create({
        unitId: kUnit,
        optionId: descOpt?.id,
        description: descFree ? desc.trim() : undefined,
        carrierOptionId: empOpt?.id,
        carrier: empFree ? kEmpText.trim() || undefined : undefined,
        photoFileId,
      });
    },
    onSuccess: (p) => {
      toast(`Notificación enviada a ${p.unitCode}.`);
      setDesc('');
      setKOpt('');
      setKEmp('');
      setKEmpText('');
      setKPhoto(null);
      setKFileKey((k) => k + 1);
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
    if (kPhoto && (!['image/jpeg', 'image/png', 'image/webp'].includes(kPhoto.type) || kPhoto.size > 8 * 1024 * 1024)) return toast('La foto tiene que ser JPG, PNG o WEBP de hasta 8 MB.');
    if (kUnit && (descFree ? desc.trim() : descOpt)) createPkg.mutate();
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
            {descOpts.length > 0 && (
              <label htmlFor="kO">
                Qué llegó
                <select id="kO" required value={kOpt} onChange={(e) => setKOpt(e.target.value)}>
                  <option value="">Elegí…</option>
                  {descOpts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
            )}
            {descFree && (
              <label htmlFor="kD">
                {descOpts.length ? 'Detalle' : 'Descripción'}
                <input id="kD" name="desc" required minLength={2} placeholder="Caja pequeña · Courier" value={desc} onChange={(e) => setDesc(e.target.value)} />
              </label>
            )}
            {empOpts.length > 0 && (
              <label htmlFor="kE">
                Empresa
                <select id="kE" value={kEmp} onChange={(e) => setKEmp(e.target.value)}>
                  <option value="">Sin dato</option>
                  {empOpts.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </label>
            )}
            {empFree && (
              <label htmlFor="kEt">
                ¿Cuál empresa?
                <input id="kEt" maxLength={60} value={kEmpText} onChange={(e) => setKEmpText(e.target.value)} />
              </label>
            )}
            <label htmlFor="kF">
              Foto (opcional desde el panel)
              <input key={kFileKey} id="kF" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setKPhoto(e.target.files?.[0] ?? null)} />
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
                  <th>Foto</th>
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
                    <td>
                      {p.photoUrl ? (
                        <button className="btn sm" style={{ padding: 0, overflow: 'hidden', width: 40, height: 40 }} onClick={() => setViewPkg(p)} aria-label={`Ver foto del paquete de ${p.unitCode}`}>
                          <img src={p.photoUrl} alt="" style={{ width: 40, height: 40, objectFit: 'cover', display: 'block' }} />
                        </button>
                      ) : (
                        <span className="mute">–</span>
                      )}
                    </td>
                    <td>{p.unitCode}</td>
                    <td>{p.carrier ? `${p.description} · ${p.carrier}` : p.description}</td>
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
      {canManage && <ParcelOptionsPanel />}
      <SecurityPanel />
      {viewPkg?.photoUrl && (
        <Modal title={`Paquete · ${viewPkg.unitCode}`} sub={[viewPkg.description, viewPkg.carrier, viewPkg.receivedByName && `recibió ${viewPkg.receivedByName}`, hhmm(viewPkg.receivedAt)].filter(Boolean).join(' · ')} onClose={() => setViewPkg(null)}>
          <img src={viewPkg.photoUrl} alt={`Foto del paquete de ${viewPkg.unitCode}`} style={{ width: '100%', maxHeight: '70vh', objectFit: 'contain', borderRadius: 12 }} />
        </Modal>
      )}
    </>
  );
}
