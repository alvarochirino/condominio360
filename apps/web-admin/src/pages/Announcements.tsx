import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Announcement, AnnouncementType } from '@condominio360/shared';
import { api } from '../api';
import { AgendaPanel } from './Community';
import { EcoPanel } from './EcoPanel';
import { GreenPanel, KidsContentPanel } from './Green';
import { Badge, Empty, ErrorBox, Modal } from '../components/ui';

const TYPES: Record<AnnouncementType, string> = {
  ALQUILER: 'Ambiente en alquiler',
  OBRA: 'Trabajo en curso',
  EVENTO: 'Evento',
  PAGO: 'Fechas de pago',
  AVISO: 'Aviso',
};
const ACTIONS = [
  ['pay', 'Pagar expensas'],
  ['reserve', 'Ver fechas / reservar'],
  ['interest', 'Me interesa / confirmo'],
  ['detail', 'Ver detalle'],
] as const;

/** Editor del carrusel de portada que ven los residentes en la app. */
export function AnnouncementsPage() {
  const qc = useQueryClient();
  const [editing, setEditing] = useState<Partial<Announcement> | null>(null);
  const list = useQuery({ queryKey: ['announcements'], queryFn: () => api.announcements.list(true) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['announcements'] });
  const toggle = useMutation({ mutationFn: (a: Announcement) => api.announcements.update(a.id, { visible: !a.visible }), onSuccess: refresh });
  const remove = useMutation({ mutationFn: (id: string) => api.announcements.remove(id), onSuccess: refresh });

  return (
    <div className="panel">
      <h2>
        Publicaciones del carrusel
        <button className="btn pri" onClick={() => setEditing({ type: 'AVISO', visible: true, sortOrder: (list.data?.length ?? 0) + 1 })}>Nueva publicación</button>
      </h2>
      <p className="mute">Lo que publiques aquí aparece en la portada de la app de los residentes, en el orden indicado.</p>
      <ErrorBox error={list.error ?? toggle.error ?? remove.error} />
      {list.data?.length === 0 && <Empty>Todavía no hay publicaciones.</Empty>}
      <div className="grid2e">
        {list.data?.map((a) => (
          <div key={a.id} className="panel" style={{ opacity: a.visible ? 1 : 0.55 }}>
            {a.imageUrl && <img src={a.imageUrl} alt="" style={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 10 }} />}
            <div className="acts" style={{ margin: '0.5rem 0' }}>
              <Badge tone="info">{TYPES[a.type]}</Badge>
              {!a.visible && <Badge>Oculta</Badge>}
              <span className="mute">#{a.sortOrder}</span>
            </div>
            <h3>{a.title}</h3>
            <p className="mute">{a.body}</p>
            {a.progress !== null && (
              <div className="meter" title={`${a.progress} %`}><i style={{ width: `${a.progress}%`, background: "var(--green)" }} /></div>
            )}
            <div className="acts" style={{ marginTop: '0.8rem' }}>
              <button className="btn sm" onClick={() => setEditing(a)}>Editar</button>
              <button className="btn sm" onClick={() => toggle.mutate(a)}>{a.visible ? 'Ocultar' : 'Mostrar'}</button>
              <button className="btn sm warn" onClick={() => confirm('¿Quitar la publicación?') && remove.mutate(a.id)}>Quitar</button>
            </div>
          </div>
        ))}
      </div>
      {editing && <Editor value={editing} onClose={() => setEditing(null)} onDone={() => { setEditing(null); void refresh(); }} />}
      <AgendaPanel />
      <GreenPanel />
      <EcoPanel />
      <KidsContentPanel />
    </div>
  );
}

function Editor({ value, onClose, onDone }: { value: Partial<Announcement>; onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState<Partial<Announcement>>(value);
  const [uploading, setUploading] = useState(false);
  const [upErr, setUpErr] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: () => {
      const body = {
        type: f.type,
        title: f.title,
        body: f.body,
        imageUrl: f.imageUrl ?? undefined,
        ctaLabel: f.ctaLabel ?? undefined,
        ctaAction: f.ctaAction ?? undefined,
        progress: f.type === 'OBRA' && f.progress !== null && f.progress !== undefined ? Number(f.progress) : undefined,
        visible: f.visible,
        sortOrder: Number(f.sortOrder ?? 0),
      };
      return f.id ? api.announcements.update(f.id, body) : api.announcements.create(body);
    },
    onSuccess: onDone,
  });

  async function upload(file: File) {
    setUpErr(null);
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) {
      setUpErr('Usá una imagen JPG, PNG o WEBP de hasta 8 MB.');
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await api.files.upload(form);
      setF((x) => ({ ...x, imageUrl: r.url }));
    } catch (e) {
      setUpErr(e instanceof Error ? e.message : 'No se pudo subir la foto');
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal title={f.id ? 'Editar publicación' : 'Nueva publicación'} onClose={onClose}>
      <form className="fstack" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <div className="form">
          <label>Tipo
            <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as AnnouncementType })}>
              {Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label>Orden<input type="number" value={f.sortOrder ?? 0} onChange={(e) => setF({ ...f, sortOrder: Number(e.target.value) })} /></label>
        </div>
        <label>Título<input required maxLength={100} value={f.title ?? ''} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
        <label>Texto<textarea required rows={3} maxLength={1000} value={f.body ?? ''} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
        <label>Foto
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
        </label>
        {uploading && <span className="mute">Subiendo…</span>}
        {upErr && <p className="note" role="alert" style={{ color: 'var(--red)' }}>{upErr}</p>}
        {f.imageUrl && <img src={f.imageUrl} alt="" style={{ width: '100%', maxHeight: 160, objectFit: 'cover', borderRadius: 10 }} />}
        <div className="form">
          <label>Texto del botón<input maxLength={30} value={f.ctaLabel ?? ''} onChange={(e) => setF({ ...f, ctaLabel: e.target.value })} /></label>
          <label>Acción
            <select value={f.ctaAction ?? ''} onChange={(e) => setF({ ...f, ctaAction: e.target.value })}>
              <option value="">Sin acción</option>
              {ACTIONS.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          {f.type === 'OBRA' && (
            <label>Avance (%)<input type="number" min={0} max={100} value={f.progress ?? 0} onChange={(e) => setF({ ...f, progress: Number(e.target.value) })} /></label>
          )}
        </div>
        <ErrorBox error={save.error} />
        <button className="btn pri" disabled={save.isPending || uploading}>Guardar</button>
      </form>
    </Modal>
  );
}
