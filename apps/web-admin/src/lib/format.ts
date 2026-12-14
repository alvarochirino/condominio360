/** Formatos del prototipo admin (`fmt`, `pct`, `perLabel`, `hhmm`), en es-BO y hora de La Paz. */
export const fmt = (n: number, d = 0) => Number(n || 0).toLocaleString('es-BO', { minimumFractionDigits: d, maximumFractionDigits: d });
export const pct = (v: number) => fmt((v || 0) * 100, 0) + '%';

const MES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
/** "2026-12" → "dic. 2026". */
export const perLabel = (p: string) => {
  const [y, m] = p.split('-');
  return `${MES[Number(m) - 1]} ${y}`;
};

const TZ = 'America/La_Paz';
export const localDate = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: TZ });
export const currentPeriod = () => localDate().slice(0, 7);
export const hhmm = (d: Date | string) =>
  new Date(d).toLocaleTimeString('es-BO', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ });

/** `bs(n)` del prototipo, a partir de centavos. */
export const bs = (cents: number) => 'Bs ' + fmt(cents / 100, 2);
