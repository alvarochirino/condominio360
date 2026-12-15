/**
 * Formatos del prototipo de la app: `fmt`, `bs`, `dur`, `hh`, `shortD`, `dayName`, `longDate`.
 * Importes en centavos de Bs; fechas mostradas en America/La_Paz.
 */
export const TZ = 'America/La_Paz';
export const DOW = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const MON = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** `fmt(n, d)`: separador de miles «.» y decimal «,» (es-BO). No depende de Intl para que sea igual en Hermes. */
export function fmt(n: number, d = 2): string {
  const neg = n < 0;
  const fixed = Math.abs(n || 0).toFixed(d);
  const [int, dec] = fixed.split('.');
  const withDots = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return (neg ? '-' : '') + withDots + (dec ? ',' + dec : '');
}
/** `bs(n)` con el importe en centavos. */
export const bs = (cents: number) => 'Bs ' + fmt(cents / 100);
/** kWh desde Wh con 1 decimal. */
export const kwh = (wh: number, d = 1) => fmt(wh / 1000, d);

export const dur = (m: number) => (m < 60 ? Math.round(m) + ' min' : Math.floor(m / 60) + ' h ' + String(Math.round(m % 60)).padStart(2, '0') + ' min');
export const hh = (m: number) => String(Math.floor(m / 60) % 24).padStart(2, '0') + ':' + String(Math.round(m) % 60).padStart(2, '0');

/** Fecha (YYYY-MM-DD) y minutos del día en La Paz. */
export function laPaz(d: Date = new Date()): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).formatToParts(d);
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return { date: `${g('year')}-${g('month')}-${g('day')}`, minutes: (Number(g('hour')) % 24) * 60 + Number(g('minute')) };
}
export const timeLaPaz = (iso: string) => hh(laPaz(new Date(iso)).minutes);

const dObj = (s: string) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
export const addD = (s: string, n: number) => {
  const d = dObj(s);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
export const cap1 = (s: string) => s[0].toUpperCase() + s.slice(1);
export const longDate = (s: string) => {
  const d = dObj(s);
  return DOW[d.getUTCDay()] + ' ' + d.getUTCDate() + ' de ' + MON[d.getUTCMonth()];
};
export const shortD = (s: string) => {
  const d = dObj(s);
  return d.getUTCDate() + ' ' + MON[d.getUTCMonth()].slice(0, 3) + '.';
};
export const dayNum = (s: string) => dObj(s).getUTCDate();
export const monShort = (s: string) => MON[dObj(s).getUTCMonth()].slice(0, 3);
export function dayName(s: string): string {
  const today = laPaz().date;
  return s === today ? 'Hoy' : s === addD(today, 1) ? 'Mañana' : cap1(longDate(s));
}
/** Fecha de La Paz de un instante ISO. */
export const dateLaPaz = (iso: string) => laPaz(new Date(iso)).date;
