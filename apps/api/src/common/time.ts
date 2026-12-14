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
