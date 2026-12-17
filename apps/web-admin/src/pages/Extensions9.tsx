/**
 * Fase 9 (docs/EXTENSIONES-FASE-9.md): opciones de paquetería, foto obligatoria y contactos de emergencia.
 * Paneles con el mismo estilo del prototipo admin (`.panel`, `.form`, `table.stack`, chips y botones).
 */
import { useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { EmergencyContact, EmergencyKind, ParcelOption, ParcelOptionKind } from '@condominio360/shared';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorBox, useToast } from '../components/ui';

export function useCanManage() {
  const { me, membership } = useAuth();
  return !!me?.isSuperAdmin || membership?.role === 'ORG_ADMIN' || membership?.role === 'ADMINISTRADOR';
}

const KIND_LABEL: Record<ParcelOptionKind, string> = { DESCRIPCION: 'Qué llegó', EMPRESA: 'Empresa' };

/** «Opciones de paquetería»: la lista que el guardia elige en la app, y si la foto es obligatoria. */
export function ParcelOptionsPanel() {
  const qc = useQueryClient();
  const toast = useToast();
  const opts = useQuery({ queryKey: ['parcel-options', 'all'], queryFn: () => api.parcels.options(true) });
  const condo = useQuery({ queryKey: ['condominium'], queryFn: api.condominiums.current });
  const [n, setN] = useState<{ kind: ParcelOptionKind; label: string; freeText: boolean }>({ kind: 'DESCRIPCION', label: '', freeText: false });
  const refresh = () => qc.invalidateQueries({ queryKey: ['parcel-options'] });
  const add = useMutation({
    mutationFn: () => {
      const same = (opts.data ?? []).filter((o) => o.kind === n.kind);
      return api.parcels.createOption({ ...n, label: n.label.trim(), sortOrder: same.length ? Math.max(...same.map((o) => o.sortOrder)) + 1 : 0 });
    },
    onSuccess: () => {
      setN({ ...n, label: '', freeText: false });
      void refresh();
    },
  });
  const upd = useMutation({
    mutationFn: (x: { id: string } & Partial<ParcelOption>) => api.parcels.updateOption(x.id, { active: x.active, sortOrder: x.sortOrder }),
    onSuccess: () => void refresh(),
  });
  const photo = useMutation({
    mutationFn: (v: boolean) => api.condominiums.updateSettings({ parcelPhotoRequired: v }),
    onSuccess: (c) => {
      toast(c.settings.parcelPhotoRequired ? 'Portería tiene que sacar foto de cada paquete.' : 'La foto del paquete queda opcional.');
      void qc.invalidateQueries({ queryKey: ['condominium'] });
    },
  });
  /** Sube o baja una opción intercambiando su orden con la vecina. */
  const move = (list: ParcelOption[], i: number, d: -1 | 1) => {
    const a = list[i];
    const b = list[i + d];
    if (!a || !b) return;
    const [sa, sb] = a.sortOrder === b.sortOrder ? [i + d, i] : [b.sortOrder, a.sortOrder];
    upd.mutate({ id: a.id, sortOrder: sa });
    upd.mutate({ id: b.id, sortOrder: sb });
  };
  const onAdd = (e: FormEvent) => {
    e.preventDefault();
    if (n.label.trim().length >= 2) add.mutate();
  };
  const required = condo.data?.settings.parcelPhotoRequired ?? true;

  return (
    <section className="panel">
      <div className="ph">
        <h2>Opciones de paquetería</h2>
      </div>
      <label className="fl" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <input type="checkbox" checked={required} disabled={photo.isPending || !condo.data} onChange={(e) => photo.mutate(e.target.checked)} />
        Portería tiene que sacar foto de cada paquete al recibirlo
      </label>
      <div className="grid2e">
        {(['DESCRIPCION', 'EMPRESA'] as const).map((k) => {
          const list = (opts.data ?? []).filter((o) => o.kind === k);
          return (
            <div key={k} className="scroll">
              <table className="stack">
                <thead>
                  <tr>
                    <th>{KIND_LABEL[k]}</th>
                    <th>Orden</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {list.map((o, i) => (
                    <tr key={o.id} style={{ opacity: o.active ? 1 : 0.55 }}>
                      <td>
                        {o.label}
                        {o.freeText && <span className="mute"> · texto libre</span>}
                      </td>
                      <td>
                        <button className="btn sm" aria-label={`Subir ${o.label}`} disabled={i === 0 || upd.isPending} onClick={() => move(list, i, -1)}>↑</button>{' '}
                        <button className="btn sm" aria-label={`Bajar ${o.label}`} disabled={i === list.length - 1 || upd.isPending} onClick={() => move(list, i, 1)}>↓</button>
                      </td>
                      <td>
                        <button className="btn sm" onClick={() => upd.mutate({ id: o.id, active: !o.active })}>{o.active ? 'Pausar' : 'Habilitar'}</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        })}
      </div>
      <form className="form" style={{ marginTop: 12 }} onSubmit={onAdd}>
        <label>
          Lista
          <select value={n.kind} onChange={(e) => setN({ ...n, kind: e.target.value as ParcelOptionKind })}>
            <option value="DESCRIPCION">Qué llegó</option>
            <option value="EMPRESA">Empresa</option>
          </select>
        </label>
        <label>
          Opción
          <input required minLength={2} maxLength={60} value={n.label} onChange={(e) => setN({ ...n, label: e.target.value })} placeholder="Ej. Caja de supermercado" />
        </label>
        <label className="fl" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={n.freeText} onChange={(e) => setN({ ...n, freeText: e.target.checked })} />
          Pide escribir el detalle (como «Otro»)
        </label>
        <ErrorBox error={add.error ?? upd.error ?? photo.error} />
        <button className="btn pri" disabled={add.isPending}>Agregar opción</button>
      </form>
    </section>
  );
}

const CONTACT_KIND: Record<EmergencyKind, string> = {
  ADMINISTRACION: 'Administración',
  BOMBEROS: 'Bomberos',
  POLICIA: 'Policía',
  AMBULANCIA: 'Ambulancia',
  OTRO: 'Otro',
};

/** «Contactos de emergencia»: aparecen en Más de la app, debajo de Portería 24 horas. */
export function EmergencyContactsPanel() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ['contacts', 'all'], queryFn: () => api.condominiums.contacts(true) });
  const [n, setN] = useState<{ kind: EmergencyKind; label: string; phone: string }>({ kind: 'ADMINISTRACION', label: 'Administración', phone: '' });
  const [edit, setEdit] = useState<{ id: string; phone: string } | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ['contacts'] });
  const add = useMutation({
    mutationFn: () => {
      const max = Math.max(-1, ...(list.data ?? []).map((c) => c.sortOrder));
      return api.condominiums.createContact({ kind: n.kind, label: n.label.trim(), phone: n.phone.trim(), sortOrder: max + 1 });
    },
    onSuccess: () => {
      setN({ kind: 'OTRO', label: '', phone: '' });
      void refresh();
    },
  });
  const upd = useMutation({
    mutationFn: (x: { id: string } & Partial<Omit<EmergencyContact, 'id'>>) => {
      const { id, ...b } = x;
      return api.condominiums.updateContact(id, b);
    },
    onSuccess: () => {
      setEdit(null);
      void refresh();
    },
  });
  const rm = useMutation({ mutationFn: (id: string) => api.condominiums.deleteContact(id), onSuccess: () => void refresh() });

  return (
    <section className="panel">
      <div className="ph">
        <h2>Contactos de emergencia</h2>
      </div>
      <div className="scroll">
        <table className="stack">
          <thead>
            <tr>
              <th>Contacto</th>
              <th>Teléfono</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.data?.map((c) => (
              <tr key={c.id} style={{ opacity: c.active ? 1 : 0.55 }}>
                <td>
                  {c.label}
                  {c.label !== CONTACT_KIND[c.kind] && <span className="mute"> · {CONTACT_KIND[c.kind]}</span>}
                </td>
                <td>
                  {edit?.id === c.id ? (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        upd.mutate({ id: c.id, phone: edit.phone.trim() });
                      }}
                      style={{ display: 'flex', gap: 6 }}
                    >
                      <input aria-label={`Teléfono de ${c.label}`} required value={edit.phone} onChange={(e) => setEdit({ id: c.id, phone: e.target.value })} style={{ width: 140 }} />
                      <button className="btn sm pri" disabled={upd.isPending}>Guardar</button>
                    </form>
                  ) : (
                    <button className="btn sm" title="Editar teléfono" onClick={() => setEdit({ id: c.id, phone: c.phone })}>{c.phone}</button>
                  )}
                </td>
                <td style={{ whiteSpace: 'nowrap' }}>
                  <button className="btn sm" onClick={() => upd.mutate({ id: c.id, active: !c.active })}>{c.active ? 'Pausar' : 'Habilitar'}</button>{' '}
                  <button className="btn sm" onClick={() => window.confirm(`¿Quitar ${c.label}?`) && rm.mutate(c.id)}>Quitar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form
        className="form"
        style={{ marginTop: 12 }}
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <label>
          Tipo
          <select value={n.kind} onChange={(e) => { const k = e.target.value as EmergencyKind; setN({ ...n, kind: k, label: k === 'OTRO' ? '' : CONTACT_KIND[k] }); }}>
            {Object.entries(CONTACT_KIND).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
        <label>Nombre en la app<input required minLength={2} maxLength={40} value={n.label} onChange={(e) => setN({ ...n, label: e.target.value })} /></label>
        <label>Teléfono<input required value={n.phone} onChange={(e) => setN({ ...n, phone: e.target.value })} placeholder="+591 3 3400000" /></label>
        <p className="mute">Administración suena con tono de intercomunicador antes de llamar; bomberos, policía y ambulancia marcan directo.</p>
        <ErrorBox error={add.error ?? upd.error ?? rm.error} />
        <button className="btn pri" disabled={add.isPending}>Agregar contacto</button>
      </form>
    </section>
  );
}
