import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CommonArea } from '@condominio360/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, ErrorBox, Modal, useToast } from '../components/ui';
import { bs, hhmm, localDate } from '../lib/format';
import { unitLabel } from '../lib/units';

const errMsg = (e: unknown) => (e instanceof Error ? e.message : 'Ocurrió un error');
/** Fecha local AAAA-MM-DD sumando días (`dateStr(off)` del prototipo). */
const dateStr = (off = 0) => localDate(new Date(Date.now() + off * 86_400_000));

/** Inicio y fin de un turno "HH:MM–HH:MM" en hora de Bolivia; un fin 00:00 es la medianoche siguiente. */
function slotRange(date: string, slot: string) {
  const startsAt = new Date(`${date}T${slot.slice(0, 5)}:00-04:00`);
  let endsAt = new Date(`${date}T${slot.slice(6)}:00-04:00`);
  if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86_400_000);
  return { startsAt: startsAt.toISOString(), endsAt: endsAt.toISOString() };
}

/**
 * Áreas comunes y reservas: `V.reservas` de docs/prototipos/admin-v0.1.html.
 * La administración reserva a nombre de una unidad; la tarifa se carga al estado de cuenta.
 */
export function ReservationsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const areasQ = useQuery({ queryKey: ['areas'], queryFn: api.reservations.areas });
  const units = useQuery({ queryKey: ['units'], queryFn: () => api.units.list() });
  const res = useQuery({
    queryKey: ['reservations', 'upcoming'],
    queryFn: () => api.reservations.list({ from: new Date().toISOString() }),
  });
  const areas = useMemo(() => (areasQ.data ?? []).filter((a) => a.active), [areasQ.data]);
  const byId = useMemo(() => new Map<string, CommonArea>(areas.map((a) => [a.id, a])), [areas]);

  const [areaId, setAreaId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [date, setDate] = useState(dateStr(1));
  const [slot, setSlot] = useState('');
  const [photosOf, setPhotosOf] = useState<CommonArea | null>(null);
  // Editar áreas (PATCH /common-areas/:id) es de ORG_ADMIN y ADMINISTRADOR (y el superadministrador).
  const { me, membership } = useAuth();
  const canEdit = !!me?.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'ADMINISTRADOR';
  const area = byId.get(areaId) ?? areas[0];
  useEffect(() => {
    if (area && !area.slots.includes(slot)) setSlot(area.slots[0] ?? '');
  }, [area, slot]);
  useEffect(() => {
    if (!unitId && units.data?.length) setUnitId(units.data[0].id);
  }, [units.data, unitId]);

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['reservations'] });
    void qc.invalidateQueries({ queryKey: ['units'] });
    void qc.invalidateQueries({ queryKey: ['finance'] });
  };
  const create = useMutation({
    mutationFn: () => api.reservations.create({ commonAreaId: area!.id, unitId, ...slotRange(date, slot) }),
    onSuccess: (r) => {
      toast(`Reserva confirmada${area!.priceCents ? ` y cargada a ${r.unitCode}` : ''}.`);
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });
  const cancel = useMutation({
    mutationFn: (id: string) => api.reservations.cancel(id),
    onSuccess: (r) => {
      toast(r.penaltyCents ? 'Reserva cancelada con penalización del 50 %.' : 'Reserva cancelada.');
      refresh();
    },
    onError: (e) => toast(errMsg(e)),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!area || !slot || !unitId) return;
    if (date < dateStr()) return toast('La fecha ya pasó.');
    create.mutate();
  };

  const upcoming = (res.data ?? []).filter((r) => r.status === 'PENDING' || r.status === 'APPROVED');

  return (
    <>
      <header className="vh">
        <div>
          <h1>Áreas comunes y reservas</h1>
          <p className="sub">Cupos, turnos, garantías y penalizaciones configurables por área. El costo se carga al estado de cuenta de la unidad.</p>
        </div>
      </header>
      <ErrorBox error={areasQ.error ?? units.error ?? res.error} />
      {photosOf && <AreaPhotos area={photosOf} onClose={() => setPhotosOf(null)} />}
      <div className="grid2e">
        <section className="panel">
          <div className="ph">
            <h2>Nueva reserva</h2>
          </div>
          <form id="fRes" className="form" onSubmit={submit}>
            <label htmlFor="rA">
              Área
              <select id="rA" name="area" value={area?.id ?? ''} onChange={(e) => setAreaId(e.target.value)}>
                {areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="rU">
              Unidad
              <select id="rU" name="unit" value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                {units.data?.map((u) => (
                  <option key={u.id} value={u.id}>
                    {unitLabel(u)}
                  </option>
                ))}
              </select>
            </label>
            <label htmlFor="rD">
              Fecha
              <input id="rD" name="date" type="date" min={dateStr()} value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label htmlFor="rS">
              Turno
              <select id="rS" name="slot" value={slot} onChange={(e) => setSlot(e.target.value)}>
                {area?.slots.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <button className="btn pri" type="submit" disabled={create.isPending}>
              Reservar
            </button>
          </form>
          <p className="note" id="rMsg">
            {area?.rules}
          </p>
        </section>
        <section className="panel">
          <div className="ph">
            <h2>Reglamento por área</h2>
          </div>
          <div className="scroll">
            <table className="stack">
              <thead>
                <tr>
                  <th>Área</th>
                  <th className="num">Cupo/turno</th>
                  <th className="num">Tarifa</th>
                  <th className="num">Garantía</th>
                  {canEdit && <th>Fotos</th>}
                </tr>
              </thead>
              <tbody>
                {areas.map((a) => (
                  <tr key={a.id}>
                    <td>{a.name}</td>
                    <td className="num">{a.maxPerSlot}</td>
                    <td className="num">{a.priceCents ? bs(a.priceCents) : 'Sin costo'}</td>
                    <td className="num">{a.depositCents ? bs(a.depositCents) : '–'}</td>
                    {canEdit && (
                      <td>
                        <button type="button" className="btn sm" onClick={() => setPhotosOf(a)} aria-label={`Fotos de ${a.name}`}>
                          {a.photos.length ? `${a.photos.length} foto${a.photos.length > 1 ? 's' : ''}` : 'Agregar'}
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="note">Cancelación con menos de 24 h: penalización del 50 % de la tarifa.</p>
        </section>
      </div>
      <section className="panel">
        <div className="ph">
          <h2>Próximas reservas</h2>
        </div>
        <div className="scroll">
          <table className="stack">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Turno</th>
                <th>Área</th>
                <th>Unidad</th>
                <th className="num">Tarifa</th>
                <th className="num">Garantía</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {upcoming.map((r) => {
                const a = byId.get(r.commonAreaId);
                return (
                  <tr key={r.id}>
                    <td>{localDate(new Date(r.startsAt))}</td>
                    <td>
                      {hhmm(r.startsAt)}–{hhmm(r.endsAt)}
                    </td>
                    <td>{r.commonAreaName}</td>
                    <td>{r.unitCode}</td>
                    <td className="num">{a?.priceCents ? bs(a.priceCents) : '–'}</td>
                    <td className="num">{a?.depositCents ? bs(a.depositCents) : '–'}</td>
                    <td>
                      <button className="btn sm warn" onClick={() => cancel.mutate(r.id)} disabled={cancel.isPending}>
                        Cancelar
                      </button>
                    </td>
                  </tr>
                );
              })}
              {res.data && upcoming.length === 0 && (
                <tr>
                  <td colSpan={7} className="empty">Sin reservas.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

/** Las fotos se cargan con POST /files (JPG, PNG o WEBP de hasta 8 MB, igual que la API). */
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const PHOTO_MAX_BYTES = 8 * 1024 * 1024;
const MAX_PHOTOS = 8;

/**
 * Fotos de un área común: la primera es la portada que ve el residente al reservar en la app; las demás
 * forman la tira de miniaturas. Sin fotos, la app muestra la ilustración del prototipo (`spaceSvg`).
 */
function AreaPhotos({ area, onClose }: { area: CommonArea; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [photos, setPhotos] = useState<string[]>(area.photos);
  const [uploading, setUploading] = useState(false);
  const [upErr, setUpErr] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => api.reservations.updateArea(area.id, { photos }),
    onSuccess: async () => {
      await qc.invalidateQueries({ queryKey: ['areas'] });
      toast(`Fotos de ${area.name} guardadas`);
      onClose();
    },
  });

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUpErr(null);
    const list = Array.from(files).slice(0, MAX_PHOTOS - photos.length);
    const bad = list.find((f) => !PHOTO_TYPES.includes(f.type) || f.size > PHOTO_MAX_BYTES);
    if (bad) {
      setUpErr(`${bad.name}: usá JPG, PNG o WEBP de hasta 8 MB.`);
      return;
    }
    setUploading(true);
    try {
      for (const file of list) {
        const form = new FormData();
        form.append('file', file);
        const r = await api.files.upload(form);
        setPhotos((x) => [...x, r.url]);
      }
    } catch (e) {
      setUpErr(errMsg(e));
    } finally {
      setUploading(false);
    }
  }

  const move = (i: number, to: number) =>
    setPhotos((x) => {
      const y = [...x];
      const [p] = y.splice(i, 1);
      y.splice(to, 0, p);
      return y;
    });

  return (
    <Modal title={`Fotos · ${area.name}`} sub="La primera es la portada en la app (2:1, ideal 1600 × 800 px); las demás, miniaturas cuadradas. JPG de menos de 500 KB." onClose={onClose}>
      <div className="fstack">
        {photos.length === 0 && <p className="mute">Sin fotos: la app muestra la ilustración del área.</p>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(150px,1fr))', gap: 10 }}>
          {photos.map((p, i) => (
            <figure key={p} style={{ margin: 0, display: 'grid', gap: 6 }}>
              <img src={p} alt={`Foto ${i + 1} de ${area.name}`} style={{ width: '100%', aspectRatio: i === 0 ? '2 / 1' : '1 / 1', objectFit: 'cover', borderRadius: 10, border: '1px solid var(--line)' }} />
              <figcaption style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {i === 0 ? (
                  <Badge tone="ok">Portada</Badge>
                ) : (
                  <button type="button" className="btn sm" onClick={() => move(i, 0)}>
                    Usar de portada
                  </button>
                )}
                <button type="button" className="btn sm warn" onClick={() => setPhotos((x) => x.filter((_, j) => j !== i))}>
                  Quitar
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
        {photos.length < MAX_PHOTOS && (
          <label>
            Agregar fotos (JPG, PNG o WEBP, hasta 8 MB; máximo {MAX_PHOTOS})
            <input type="file" accept={PHOTO_TYPES.join(',')} multiple disabled={uploading} onChange={(e) => { void upload(e.target.files); e.target.value = ''; }} />
          </label>
        )}
        {uploading && <span className="mute">Subiendo…</span>}
        {upErr && <p className="note" role="alert" style={{ color: 'var(--red)' }}>{upErr}</p>}
        <ErrorBox error={save.error} />
        <button type="button" className="btn pri" onClick={() => save.mutate()} disabled={save.isPending || uploading}>
          Guardar fotos
        </button>
      </div>
    </Modal>
  );
}
