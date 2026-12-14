import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { ApiError } from '@condominio360/shared';

/** `kpi(l,v,u,note,cls)` del prototipo admin. */
export function Kpi({ label, value, unit, note, tone }: { label: string; value: ReactNode; unit?: string; note?: ReactNode; tone?: 'sun' | 'green' | 'cyan' | 'blue' | 'red' }) {
  return (
    <div className={`kpi${tone ? ` k-${tone}` : ''}`}>
      <span>{label}</span>
      <b>
        {value}
        {unit && <small>{unit}</small>}
      </b>
      {note && <em>{note}</em>}
    </div>
  );
}

/** Compatibilidad con las pantallas existentes: Stat = Kpi. */
export function Stat({ label, value, tone }: { label: string; value: ReactNode; tone?: 'warn' | 'ev' }) {
  return <Kpi label={label} value={value} tone={tone === 'warn' ? 'red' : tone === 'ev' ? 'cyan' : undefined} />;
}

/** `.chip` del prototipo. Estados: libre/ok/cerrada/dentro (verde), cargando/encurso/autorizada (cian),
 *  falla/mora/vencido/alta (rojo), reservado/abierta/proximo/pendiente (amarillo). */
export type ChipKind =
  | 'libre' | 'ok' | 'cerrada' | 'dentro'
  | 'cargando' | 'encurso' | 'autorizada'
  | 'falla' | 'mora' | 'vencido' | 'alta'
  | 'reservado' | 'abierta' | 'proximo' | 'pendiente'
  | 'salio';

export function Chip({ kind, children }: { kind?: ChipKind; children: ReactNode }) {
  return <span className={`chip${kind ? ` ${kind}` : ''}`}>{children}</span>;
}

const BADGE_TO_CHIP = { ok: 'ok', warn: 'pendiente', err: 'falla', info: 'encurso' } as const;
/** Compatibilidad con las pantallas existentes: Badge = Chip. */
export function Badge({ tone, children }: { tone?: 'ok' | 'warn' | 'err' | 'info'; children: ReactNode }) {
  return <Chip kind={tone ? BADGE_TO_CHIP[tone] : undefined}>{children}</Chip>;
}

/** `modal(html)` del prototipo: fondo .modal, hoja .sheet, cabecera .ph con botón "Cerrar". Escape y clic afuera cierran. */
export function Modal({ title, sub, onClose, children }: { title: string; sub?: ReactNode; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ph">
          {sub ? (
            <div>
              <h2>{title}</h2>
              <p className="sub">{sub}</p>
            </div>
          ) : (
            <h2>{title}</h2>
          )}
          <button className="btn sm" onClick={onClose}>
            Cerrar
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** `toast(msg)` del prototipo: pila abajo a la derecha, cada aviso dura 4,2 s. */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<{ id: number; msg: string }[]>([]);
  const push = useCallback((msg: string) => {
    const id = Date.now() + Math.random();
    setItems((x) => [...x, { id, msg }]);
    setTimeout(() => setItems((x) => x.filter((i) => i.id !== id)), 4200);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div id="toast" aria-live="polite">
        {items.map((i) => (
          <div key={i.id}>{i.msg}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  const msg = error instanceof ApiError || error instanceof Error ? error.message : 'Ocurrió un error';
  return <p className="err">{msg}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="empty">{children}</div>;
}

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('es-BO', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const fmtDateTime = (iso: string | null | undefined) =>
  iso
    ? new Date(iso).toLocaleString('es-BO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
    : '—';

/** Convierte "1.234,50" o "1234.5" a centavos. */
export function parseBs(value: string): number {
  const clean = value.replace(/\s|Bs/gi, '');
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  return Math.round(Number(normalized) * 100);
}
