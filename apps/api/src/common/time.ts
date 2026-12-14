/** Bolivia (America/La_Paz) es UTC-4 todo el año, sin horario de verano. */
const OFFSET_MIN = -4 * 60;

/** Día local de La Paz para un instante: fecha YYYY-MM-DD, minutos transcurridos y su inicio en UTC. */
export function laPazDay(now: Date = new Date()) {
  const local = new Date(now.getTime() + OFFSET_MIN * 60_000);
  const date = local.toISOString().slice(0, 10);
  const minuteOfDay = local.getUTCHours() * 60 + local.getUTCMinutes();
  const start = new Date(`${date}T00:00:00-04:00`);
  return { date, minuteOfDay, start };
}

const MES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
/** "2026-12" → "dic. 2026" (perLabel del prototipo). Otros textos se devuelven tal cual. */
export const periodLabel = (p: string) => (/^\d{4}-\d{2}$/.test(p) ? `${MES[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}` : p);

/** Período AAAA-MM de La Paz para un instante. */
export const laPazPeriod = (now: Date = new Date()) => laPazDay(now).date.slice(0, 7);

/** "2026-12" → "2027-01". */
export function nextPeriod(p: string) {
  const [y, m] = p.split('-').map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

/** Inicio y fin (exclusivo) en UTC del mes AAAA-MM en hora de La Paz. */
export function periodRange(p: string) {
  return { from: new Date(`${p}-01T00:00:00-04:00`), to: new Date(`${nextPeriod(p)}-01T00:00:00-04:00`) };
}
