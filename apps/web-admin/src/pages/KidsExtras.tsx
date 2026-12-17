/**
 * Fase 13 (extensión aprobada — docs/EXTENSIONES-FASE-9.md): administración de «Guardianes del monte»
 * (estaciones de principios) y de «La tele del velatacú» (videos curados de YouTube, Vimeo o MP4 propio).
 */
import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AUDIENCE_LABEL, KIDS_CHANNEL_NAME, KIDS_GAME_NAME, type KidsContentRow, type KidsMode } from '@condominio360/shared';
import { api } from '../api';
import { ErrorBox, Modal, useToast } from '../components/ui';

const SCENES = ['plaza', 'bici', 'pool', 'night', 'trash', 'curichi', 'drop', 'tap', 'tree', 'bat', 'curve', 'share', 'sun', 'dog', 'vote'];
const ICONS: Record<string, string> = { box: 'Caja (reciclar)', drop: 'Gota (agua)', bolt: 'Rayo (energía)', tree: 'Árbol', alert: 'Alerta (no quemar)', leaf: 'Hoja (animales)', home: 'Casa (lo común)', star: 'Estrella', kid: 'Velatacú', gift: 'Regalo' };

interface Sit {
  texto: string;
  escena: string;
  opciones: string;
  correcta: number;
  explica: string;
}
interface Principio {
  title: string;
  icon: string;
  color: string;
  intro: string;
  sits: Sit[];
}
const blankSit = (): Sit => ({ texto: '', escena: 'plaza', opciones: '', correcta: 0, explica: '' });
const blank = (): Principio => ({ title: '', icon: 'leaf', color: '#18764a', intro: '', sits: [blankSit(), blankSit(), blankSit()] });

/** Fila guardada → formulario. */
export function fromRow(c: KidsContentRow): Principio {
  const d = c.data as { icon: string; color: string; intro: string; situaciones: { texto: string; escena?: string; opciones: string[]; correcta: number; explica: string }[] };
  return {
    title: c.title,
    icon: d.icon,
    color: d.color,
    intro: d.intro,
    sits: d.situaciones.map((s) => ({ texto: s.texto, escena: s.escena ?? 'plaza', opciones: s.opciones.join('\n'), correcta: s.correcta, explica: s.explica })),
  };
}
const toData = (p: Principio) => ({
  icon: p.icon,
  color: p.color,
  intro: p.intro.trim(),
  situaciones: p.sits.map((s) => ({ texto: s.texto.trim(), escena: s.escena, opciones: s.opciones.split('\n').map((x) => x.trim()).filter(Boolean), correcta: s.correcta, explica: s.explica.trim() })),
});

/** Editor de una estación: título, ícono, color, introducción y de 3 a 5 situaciones. */
function PrincipleFields({ p, set }: { p: Principio; set: (p: Principio) => void }) {
  const upd = (i: number, s: Partial<Sit>) => set({ ...p, sits: p.sits.map((x, k) => (k === i ? { ...x, ...s } : x)) });
  return (
    <>
      <label>Nombre de la estación<input required minLength={3} maxLength={160} value={p.title} onChange={(e) => set({ ...p, title: e.target.value })} placeholder="Cuidá el agua" /></label>
      <label>Ícono
        <select value={p.icon} onChange={(e) => set({ ...p, icon: e.target.value })}>
          {Object.entries(ICONS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <label>Color<input type="color" value={p.color} onChange={(e) => set({ ...p, color: e.target.value })} /></label>
      <label>Introducción<textarea required maxLength={400} value={p.intro} onChange={(e) => set({ ...p, intro: e.target.value })} /></label>
      {p.sits.map((s, i) => (
        <fieldset key={i} style={{ border: '1px solid var(--line)', borderRadius: 12, padding: 10, display: 'grid', gap: 8 }}>
          <legend className="mute">Situación {i + 1}</legend>
          <label>Situación<input required maxLength={240} value={s.texto} onChange={(e) => upd(i, { texto: e.target.value })} placeholder="Tu vecino quema hojas en el patio, ¿qué hacés?" /></label>
          <label>Escena
            <select value={s.escena} onChange={(e) => upd(i, { escena: e.target.value })}>
              {SCENES.map((x) => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label>Opciones (de 2 a 4, una por línea)<textarea required value={s.opciones} onChange={(e) => upd(i, { opciones: e.target.value })} /></label>
          <label>Correcta
            <select value={s.correcta} onChange={(e) => upd(i, { correcta: Number(e.target.value) })}>
              {['A', 'B', 'C', 'D'].map((l, k) => <option key={l} value={k}>{l}</option>)}
            </select>
          </label>
          <label>Por qué es la correcta<input required maxLength={300} value={s.explica} onChange={(e) => upd(i, { explica: e.target.value })} /></label>
          {p.sits.length > 3 && <button type="button" className="btn sm warn" onClick={() => set({ ...p, sits: p.sits.filter((_, k) => k !== i) })}>Quitar situación</button>}
        </fieldset>
      ))}
      {p.sits.length < 5 && <button type="button" className="btn sm" onClick={() => set({ ...p, sits: [...p.sits, blankSit()] })}>Agregar situación</button>}
    </>
  );
}

export function PrincipleForm() {
  const qc = useQueryClient();
  const toast = useToast();
  const [p, setP] = useState<Principio>(blank);
  const create = useMutation({
    mutationFn: () => api.kids.createContent({ kind: 'PRINCIPIO', audience: null, title: p.title.trim(), data: toData(p) }),
    onSuccess: () => {
      setP(blank());
      toast(`Estación publicada en «${KIDS_GAME_NAME}».`);
      void qc.invalidateQueries({ queryKey: ['kids'] });
    },
  });
  return (
    <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate(); }}>
      <PrincipleFields p={p} set={setP} />
      <ErrorBox error={create.error} />
      <button className="btn pri" disabled={create.isPending}>Publicar estación</button>
    </form>
  );
}

export function PrincipleEdit({ row, onClose }: { row: KidsContentRow; onClose: () => void }) {
  const qc = useQueryClient();
  const toast = useToast();
  const [p, setP] = useState<Principio>(() => fromRow(row));
  const save = useMutation({
    mutationFn: () => api.kids.updateContent(row.id, { title: p.title.trim(), data: toData(p) }),
    onSuccess: () => {
      toast('Estación actualizada.');
      void qc.invalidateQueries({ queryKey: ['kids'] });
      onClose();
    },
  });
  return (
    <Modal title={row.title} sub={KIDS_GAME_NAME} onClose={onClose}>
      <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }}>
        <PrincipleFields p={p} set={setP} />
        <ErrorBox error={save.error} />
        <button className="btn pri" disabled={save.isPending}>Guardar</button>
      </form>
    </Modal>
  );
}

/** Reconoce el enlace sólo pa’ la vista previa; la validación real la hace la API. */
export function previewOf(url: string): { provider: 'youtube' | 'vimeo'; videoId: string } | null {
  const yt = /(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/.exec(url);
  if (yt) return { provider: 'youtube', videoId: yt[1] };
  const vm = /vimeo\.com\/(?:video\/)?(\d{5,12})(?:[/?#]|$)/.exec(url);
  return vm ? { provider: 'vimeo', videoId: vm[1] } : null;
}

export function VideoPreview({ provider, videoId, fileUrl }: { provider: string; videoId?: string | null; fileUrl?: string | null }) {
  const src =
    provider === 'youtube'
      ? `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&playsinline=1&fs=0&iv_load_policy=3&modestbranding=1`
      : provider === 'vimeo'
        ? `https://player.vimeo.com/video/${videoId}?title=0&byline=0&portrait=0&dnt=1`
        : null;
  return (
    <div style={{ aspectRatio: '16 / 9', background: '#000', borderRadius: 14, overflow: 'hidden' }}>
      {src ? (
        <iframe src={src} title="Vista previa" allow="autoplay; encrypted-media" sandbox="allow-scripts allow-same-origin allow-presentation" referrerPolicy="strict-origin-when-cross-origin" style={{ border: 0, width: '100%', height: '100%' }} />
      ) : fileUrl ? (
        <video src={fileUrl} controls style={{ width: '100%', height: '100%' }} />
      ) : null}
    </div>
  );
}

export function CanalForm() {
  const qc = useQueryClient();
  const toast = useToast();
  const [f, setF] = useState({ title: '', audience: 'changuito' as KidsMode, src: 'url' as 'url' | 'file', url: '', min: '2', seg: '0', position: '0' });
  const [file, setFile] = useState<File | null>(null);
  const pv = f.src === 'url' ? previewOf(f.url) : null;
  const create = useMutation({
    mutationFn: async () => {
      const duracionSeg = Number(f.min) * 60 + Number(f.seg);
      let data: Record<string, unknown>;
      if (f.src === 'file') {
        if (!file) throw new Error('Elegí el archivo MP4');
        const form = new FormData();
        form.append('file', file);
        data = { fileId: (await api.files.upload(form)).id, duracionSeg };
      } else data = { url: f.url.trim(), duracionSeg };
      return api.kids.createContent({ kind: 'CANAL', audience: f.audience, title: f.title.trim(), data, position: Number(f.position) || 0 });
    },
    onSuccess: () => {
      setF({ ...f, title: '', url: '' });
      setFile(null);
      toast(`Video publicado en «${KIDS_CHANNEL_NAME}».`);
      void qc.invalidateQueries({ queryKey: ['kids'] });
    },
  });
  return (
    <form className="form" onSubmit={(e: FormEvent) => { e.preventDefault(); create.mutate(); }}>
      <label>Título<input required minLength={3} maxLength={160} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      <label>Edad
        <select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value as KidsMode })}>
          {Object.entries(AUDIENCE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </label>
      <label>Origen
        <select value={f.src} onChange={(e) => setF({ ...f, src: e.target.value as 'url' | 'file' })}>
          <option value="url">Enlace de YouTube o Vimeo</option>
          <option value="file">MP4 propio (hasta 50 MB)</option>
        </select>
      </label>
      {f.src === 'url' ? (
        <label>Enlace del video<input required type="url" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://www.youtube.com/watch?v=…" /></label>
      ) : (
        <label>Archivo MP4<input required type="file" accept="video/mp4" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>
      )}
      <label>Duración (min y seg)
        <span style={{ display: 'flex', gap: 6 }}>
          <input type="number" min={0} max={60} value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} />
          <input type="number" min={0} max={59} value={f.seg} onChange={(e) => setF({ ...f, seg: e.target.value })} />
        </span>
      </label>
      <label>Orden<input type="number" min={0} value={f.position} onChange={(e) => setF({ ...f, position: e.target.value })} /></label>
      {pv && <VideoPreview provider={pv.provider} videoId={pv.videoId} />}
      <p className="mute" style={{ margin: 0 }}>Sólo videos sueltos: no se aceptan listas, canales ni otros sitios. En la app se ve sin sugerencias ni enlaces de YouTube o Vimeo.</p>
      <ErrorBox error={create.error} />
      <button className="btn pri" disabled={create.isPending}>Publicar video</button>
    </form>
  );
}
