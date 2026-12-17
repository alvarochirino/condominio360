/**
 * Vistas de administración de la fase 7 (contraparte de la app: Verde Toborochi y Rincón de los velatacuses).
 * El prototipo admin v0.1 no las trae: se arman con sus mismas piezas (`panel`, `ph`, `form`, `stack`, `chip`).
 */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AUDIENCE_LABEL, type KidsContentRow, type KidsMode, type TreeSpecies } from '@condominio360/shared';
import { api } from '../api';
import { ErrorBox, Modal, useToast } from '../components/ui';
import { CanalForm, PrincipleEdit, PrincipleForm, VideoPreview } from './KidsExtras';

/** Escenas disponibles de `vidScene` (app). */
const SCENES = ['plaza', 'bici', 'pool', 'night', 'trash', 'curichi', 'drop', 'tap', 'tree', 'bat', 'curve', 'share', 'sun', 'dog', 'vote'];
const AUD = AUDIENCE_LABEL;
const KIND: Record<KidsContentRow['kind'], string> = { VIDEO: 'Video', QUIZ: 'Pregunta', NORMA: 'Norma', PRINCIPIO: 'Estación (Guardianes del monte)', CANAL: 'Video del canal (La tele del velatacú)' };
const KIND_SHORT: Record<KidsContentRow['kind'], string> = { VIDEO: 'Video', QUIZ: 'Pregunta', NORMA: 'Norma', PRINCIPIO: 'Estación', CANAL: 'Canal' };

/** Verde Toborochi: factores de captura por especie (de ejemplo, configurables) y árboles del condominio. */
export function GreenPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const species = useQuery({ queryKey: ['green', 'species'], queryFn: () => api.green.species() });
  const trees = useQuery({ queryKey: ['green', 'admin'], queryFn: () => api.green.adminTrees() });
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [f, setF] = useState({ stage: 'JOVEN' as 'ADULTO' | 'JOVEN', code: '', speciesId: '', area: '', count: '1', planted: '', heightM: '' });
  const refresh = () => qc.invalidateQueries({ queryKey: ['green'] });
  const saveSp = useMutation({
    mutationFn: (s: TreeSpecies) => api.green.saveSpecies({ key: s.key, name: s.name, scientific: s.scientific, color: s.color, kgPerYear: Number(String(edit[s.id] ?? s.kgPerYear).replace(',', '.')) }),
    onSuccess: (s) => {
      toast(`Factor de ${s.name} guardado.`);
      void refresh();
    },
  });
  const create = useMutation({
    mutationFn: () =>
      api.green.createTree({
        stage: f.stage,
        speciesId: f.speciesId || species.data![0].id,
        area: f.area.trim(),
        ...(f.stage === 'JOVEN' ? { code: f.code.trim().toUpperCase(), planted: f.planted || undefined, heightM: f.heightM ? Number(f.heightM.replace(',', '.')) : undefined } : { count: Number(f.count) }),
      }),
    onSuccess: () => {
      setF({ ...f, code: '', area: '', heightM: '' });
      toast('Árbol cargado.');
      void refresh();
    },
  });
  const toggle = useMutation({ mutationFn: (t: { id: string; active: boolean }) => api.green.updateTree(t.id, { active: !t.active }), onSuccess: () => void refresh() });
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <div className="grid2e" style={{ marginTop: 16 }}>
      <section className="panel">
        <div className="ph"><h2>Verde Toborochi · especies</h2></div>
        <p className="mute" style={{ marginTop: 0 }}>Factores ilustrativos (kg CO₂/año por árbol adulto). Calibralos con un inventario forestal. No son créditos de carbono verificados.</p>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Especie</th><th>kg/año</th><th /></tr></thead>
            <tbody>
              {species.data?.map((s) => (
                <tr key={s.id}>
                  <td><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: s.color, marginRight: 6 }} />{s.name}<br /><span className="mute"><i>{s.scientific}</i></span></td>
                  <td><input aria-label={`Factor de ${s.name}`} style={{ width: 80 }} inputMode="decimal" value={edit[s.id] ?? String(s.kgPerYear)} onChange={(e) => setEdit({ ...edit, [s.id]: e.target.value })} /></td>
                  <td><button className="btn sm" disabled={saveSp.isPending} onClick={() => saveSp.mutate(s)}>Guardar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ErrorBox error={saveSp.error} />
      </section>
      <section className="panel">
        <div className="ph"><h2>Árboles del condominio</h2></div>
        <form className="form" onSubmit={onSubmit}>
          <label>Tipo
            <select value={f.stage} onChange={(e) => setF({ ...f, stage: e.target.value as 'ADULTO' | 'JOVEN' })}>
              <option value="JOVEN">Árbol joven adoptable</option>
              <option value="ADULTO">Grupo del inventario (adultos)</option>
            </select>
          </label>
          <label>Especie
            <select value={f.speciesId} onChange={(e) => setF({ ...f, speciesId: e.target.value })}>
              {species.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </label>
          <label>Área común<input required minLength={2} value={f.area} onChange={(e) => setF({ ...f, area: e.target.value })} placeholder="Ej. Sendero norte" /></label>
          {f.stage === 'JOVEN' ? (
            <>
              <label>Código<input required pattern="[A-Za-z]-\d{3}" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} placeholder="Ej. A-070" /></label>
              <label>Plantado (mes)<input type="month" value={f.planted} onChange={(e) => setF({ ...f, planted: e.target.value })} /></label>
              <label>Altura inicial (m, opcional)<input inputMode="decimal" value={f.heightM} onChange={(e) => setF({ ...f, heightM: e.target.value })} placeholder="Ej. 0,60" /></label>
            </>
          ) : (
            <label>Cantidad<input required type="number" min={1} value={f.count} onChange={(e) => setF({ ...f, count: e.target.value })} /></label>
          )}
          <ErrorBox error={create.error} />
          <button className="btn pri" disabled={create.isPending || !species.data?.length}>Cargar árbol</button>
        </form>
        <div className="scroll" style={{ marginTop: 12 }}>
          <table className="stack">
            <thead><tr><th>Árbol</th><th>Área</th><th>Cant.</th><th>Guardián</th><th /></tr></thead>
            <tbody>
              {trees.data?.map((t) => (
                <tr key={t.id} style={{ opacity: t.active ? 1 : 0.5 }}>
                  <td>{t.code ? `${t.speciesName} · ${t.code}` : t.speciesName}<br /><span className="mute">{t.stage === 'JOVEN' ? `Joven${t.planted ? ' · ' + t.planted : ''}` : 'Inventario'}</span></td>
                  <td>{t.area}</td>
                  <td>{t.count}</td>
                  <td>{t.kidName ?? '–'}</td>
                  <td><button className="btn sm" onClick={() => toggle.mutate(t)}>{t.active ? 'Dar de baja' : 'Reactivar'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

/** Rincón de los velatacuses: videos, preguntas y normas (contenido educativo de ejemplo). */
export function KidsContentPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const list = useQuery({ queryKey: ['kids', 'content'], queryFn: () => api.kids.content() });
  const [f, setF] = useState({ kind: 'VIDEO' as KidsContentRow['kind'], audience: 'changuito' as KidsMode, title: '', min: '1 min', scenes: '', options: '', answer: '0', explain: '', scene: 'plaza' });
  const create = useMutation({
    mutationFn: () => {
      const data =
        f.kind === 'VIDEO'
          ? {
              min: f.min.trim(),
              scenes: f.scenes
                .split('\n')
                .map((l) => l.split('|').map((x) => x.trim()))
                .filter((p) => p.length === 2 && p[0] && p[1]),
            }
          : f.kind === 'QUIZ'
            ? { options: f.options.split('\n').map((x) => x.trim()).filter(Boolean), answer: Number(f.answer), explain: f.explain.trim() }
            : { scene: f.scene };
      return api.kids.createContent({ kind: f.kind, audience: f.kind === 'NORMA' ? null : f.audience, title: f.title.trim(), data });
    },
    onSuccess: () => {
      setF({ ...f, title: '', scenes: '', options: '', explain: '' });
      toast('Contenido publicado en el Rincón de los velatacuses.');
      void qc.invalidateQueries({ queryKey: ['kids'] });
    },
  });
  const toggle = useMutation({ mutationFn: (c: KidsContentRow) => api.kids.updateContent(c.id, { active: !c.active }), onSuccess: () => qc.invalidateQueries({ queryKey: ['kids'] }) });
  const [edit, setEdit] = useState<KidsContentRow | null>(null);
  const [view, setView] = useState<KidsContentRow | null>(null);
  const extra = f.kind === 'PRINCIPIO' || f.kind === 'CANAL';
  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    create.mutate();
  };
  return (
    <div className="grid2e" style={{ marginTop: 16 }}>
      <section className="panel">
        <div className="ph"><h2>Rincón de los velatacuses · contenido</h2></div>
        <div className="form" style={{ marginBottom: extra ? 12 : 0 }}>
          <label>Tipo
            <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as KidsContentRow['kind'] })}>
              {Object.entries(KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </select>
          </label>
        </div>
        {f.kind === 'PRINCIPIO' && <PrincipleForm />}
        {f.kind === 'CANAL' && <CanalForm />}
        {!extra && (
        <form className="form" onSubmit={onSubmit}>
          {f.kind !== 'NORMA' && (
            <label>Edad
              <select value={f.audience} onChange={(e) => setF({ ...f, audience: e.target.value as KidsMode })}>
                {Object.entries(AUD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </select>
            </label>
          )}
          <label>{f.kind === 'QUIZ' ? 'Pregunta' : f.kind === 'NORMA' ? 'Norma' : 'Título'}<input required minLength={3} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          {f.kind === 'VIDEO' && (
            <>
              <label>Duración<input required value={f.min} onChange={(e) => setF({ ...f, min: e.target.value })} /></label>
              <label>Escenas (una por línea: escena | texto)<textarea required value={f.scenes} onChange={(e) => setF({ ...f, scenes: e.target.value })} placeholder={'plaza | ¡Hola, velatacuses!\ntrash | La basura va en su lugar.'} /></label>
              <p className="mute" style={{ margin: 0 }}>Escenas: {SCENES.join(', ')}.</p>
            </>
          )}
          {f.kind === 'QUIZ' && (
            <>
              <label>Opciones (de 2 a 4, una por línea)<textarea required value={f.options} onChange={(e) => setF({ ...f, options: e.target.value })} /></label>
              <label>Respuesta correcta
                <select value={f.answer} onChange={(e) => setF({ ...f, answer: e.target.value })}>
                  {['A', 'B', 'C', 'D'].map((l, i) => <option key={l} value={i}>{l}</option>)}
                </select>
              </label>
              <label>Explicación<input required value={f.explain} onChange={(e) => setF({ ...f, explain: e.target.value })} /></label>
            </>
          )}
          {f.kind === 'NORMA' && (
            <label>Escena
              <select value={f.scene} onChange={(e) => setF({ ...f, scene: e.target.value })}>
                {SCENES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
          )}
          <ErrorBox error={create.error} />
          <button className="btn pri" disabled={create.isPending}>Publicar</button>
        </form>
        )}
      </section>
      <section className="panel">
        <div className="ph"><h2>Publicado</h2></div>
        <div className="scroll">
          <table className="stack">
            <thead><tr><th>Tipo</th><th>Edad</th><th>Contenido</th><th /></tr></thead>
            <tbody>
              {list.data?.map((c) => (
                <tr key={c.id} style={{ opacity: c.active ? 1 : 0.5 }}>
                  <td><span className="chip">{KIND_SHORT[c.kind]}</span></td>
                  <td>{c.audience ? AUD[c.audience] : 'Todos'}</td>
                  <td>{c.title}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {c.kind === 'PRINCIPIO' && <><button className="btn sm" onClick={() => setEdit(c)}>Editar</button>{' '}</>}
                    {c.kind === 'CANAL' && c.data.provider !== 'archivo' && <><button className="btn sm" onClick={() => setView(c)}>Ver</button>{' '}</>}
                    <button className="btn sm" onClick={() => toggle.mutate(c)}>{c.active ? 'Ocultar' : 'Mostrar'}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {edit && <PrincipleEdit row={edit} onClose={() => setEdit(null)} />}
      {view && (
        <Modal title={view.title} sub={view.audience ? AUD[view.audience] : undefined} onClose={() => setView(null)}>
          <VideoPreview provider={String(view.data.provider)} videoId={String(view.data.videoId ?? '')} />
        </Modal>
      )}
    </div>
  );
}
