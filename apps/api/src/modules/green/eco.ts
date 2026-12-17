/**
 * EcoResidente (fase 12): catálogo inicial y cálculos puros (impacto, racha, fechas, retos).
 * Todos los factores son **de ejemplo** y configurables por administración; la interfaz dice «estimado»
 * y nunca «crédito de carbono» (CLAUDE.md §6).
 */
import type { EcoCategory } from '@prisma/client';

export interface EcoActionSeed {
  category: EcoCategory;
  key: string;
  label: string;
  unit: string;
  co2eKgPerUnit: number;
  waterLPerUnit?: number;
  energyWhPerUnit?: number;
  pointsPerUnit: number;
  maxPerDay?: number;
  requiresProof?: boolean;
}

/** Clave de la acción que se registra sola al terminar una carga en SMART CHARGE. */
export const EV_ACTION_KEY = 'vehiculo_electrico';

/** Catálogo inicial (5 categorías). Factor de red 0,45 kg CO₂/kWh, el mismo de ejemplo del EMS. */
export const ECO_DEFAULT_ACTIONS: EcoActionSeed[] = [
  { category: 'RESIDUOS', key: 'reciclables', label: 'Reciclables entregados', unit: 'kg', co2eKgPerUnit: 0.9, pointsPerUnit: 2, maxPerDay: 50 },
  { category: 'RESIDUOS', key: 'compost', label: 'Orgánicos compostados', unit: 'kg', co2eKgPerUnit: 0.5, pointsPerUnit: 1, maxPerDay: 30 },
  { category: 'RESIDUOS', key: 'punto_limpio', label: 'Pilas y electrónicos al punto limpio', unit: 'kg', co2eKgPerUnit: 1.5, pointsPerUnit: 3, maxPerDay: 20 },
  { category: 'ENERGIA', key: 'ahorro_medidor', label: 'Ahorro en el medidor frente a tu promedio', unit: 'kWh', co2eKgPerUnit: 0.45, energyWhPerUnit: 1000, pointsPerUnit: 1, maxPerDay: 500 },
  { category: 'ENERGIA', key: 'standby', label: 'Apagué los equipos en standby', unit: 'día', co2eKgPerUnit: 0.15, energyWhPerUnit: 330, pointsPerUnit: 1, maxPerDay: 1 },
  { category: 'EQUIPOS', key: 'led', label: 'Cambio a focos LED', unit: 'equipo', co2eKgPerUnit: 20, energyWhPerUnit: 45_000, pointsPerUnit: 5, maxPerDay: 30 },
  { category: 'EQUIPOS', key: 'aire_inverter', label: 'Aire acondicionado inverter', unit: 'equipo', co2eKgPerUnit: 300, energyWhPerUnit: 600_000, pointsPerUnit: 50, maxPerDay: 3, requiresProof: true },
  { category: 'EQUIPOS', key: 'heladera', label: 'Heladera eficiente', unit: 'equipo', co2eKgPerUnit: 150, energyWhPerUnit: 300_000, pointsPerUnit: 40, maxPerDay: 2, requiresProof: true },
  { category: 'EQUIPOS', key: 'termotanque_solar', label: 'Termotanque solar', unit: 'equipo', co2eKgPerUnit: 400, energyWhPerUnit: 900_000, pointsPerUnit: 60, maxPerDay: 1, requiresProof: true },
  { category: 'AGUA', key: 'fuga', label: 'Reparé una fuga', unit: 'acción', co2eKgPerUnit: 1, waterLPerUnit: 3000, pointsPerUnit: 10, maxPerDay: 3 },
  { category: 'AGUA', key: 'aireadores', label: 'Aireadores en grifos y ducha', unit: 'equipo', co2eKgPerUnit: 0.5, waterLPerUnit: 1500, pointsPerUnit: 3, maxPerDay: 10 },
  { category: 'AGUA', key: 'lluvia', label: 'Cosecha de agua de lluvia', unit: 'litros', co2eKgPerUnit: 0.0003, waterLPerUnit: 1, pointsPerUnit: 0.02, maxPerDay: 2000 },
  { category: 'AGUA', key: 'riego_nocturno', label: 'Riego nocturno', unit: 'día', co2eKgPerUnit: 0.01, waterLPerUnit: 20, pointsPerUnit: 1, maxPerDay: 1 },
  { category: 'MOVILIDAD', key: 'micro', label: 'Viaje en micro', unit: 'km', co2eKgPerUnit: 0.1, pointsPerUnit: 0.2, maxPerDay: 100 },
  { category: 'MOVILIDAD', key: 'bici', label: 'Bicicleta', unit: 'km', co2eKgPerUnit: 0.17, pointsPerUnit: 0.5, maxPerDay: 60 },
  { category: 'MOVILIDAD', key: 'a_pie', label: 'A pie', unit: 'km', co2eKgPerUnit: 0.17, pointsPerUnit: 0.5, maxPerDay: 30 },
  { category: 'MOVILIDAD', key: 'compartido', label: 'Auto compartido', unit: 'km', co2eKgPerUnit: 0.08, pointsPerUnit: 0.2, maxPerDay: 200 },
  { category: 'MOVILIDAD', key: EV_ACTION_KEY, label: 'Vehículo eléctrico', unit: 'km', co2eKgPerUnit: 0.12, pointsPerUnit: 0.2, maxPerDay: 400 },
];

export interface Factors {
  co2eKgPerUnit: number;
  waterLPerUnit: number;
  energyWhPerUnit: number;
  pointsPerUnit: number;
}

/** Impacto estimado de una cantidad (redondeado como se guarda). */
export function impact(a: Factors, quantity: number) {
  return {
    co2eKg: Math.round(a.co2eKgPerUnit * quantity * 100) / 100,
    waterL: Math.round(a.waterLPerUnit * quantity),
    energyWh: Math.round(a.energyWhPerUnit * quantity),
    points: Math.round(a.pointsPerUnit * quantity),
  };
}

/** Días entre dos fechas AAAA-MM-DD. */
export const dayDiff = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);

/** Fecha válida para registrar: no futura y como mucho 31 días atrás. Devuelve el error o null. */
export function checkLogDate(date: string, today: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return 'Fecha inválida';
  const d = dayDiff(date, today);
  if (d < 0) return 'No se registran acciones a futuro';
  if (d > 31) return 'Sólo se registran acciones de los últimos 31 días';
  return null;
}

/** Se edita o borra dentro de las 48 h de registrado. */
export const EDIT_WINDOW_MS = 48 * 3_600_000;
export const canEdit = (createdAt: Date, now = Date.now()) => now - createdAt.getTime() <= EDIT_WINDOW_MS;

/** Lunes (AAAA-MM-DD) de la semana de una fecha. */
export function weekStart(date: string) {
  const d = new Date(date + 'T12:00:00Z');
  const dow = (d.getUTCDay() + 6) % 7; // lunes = 0
  return new Date(d.getTime() - dow * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Racha semanal: semanas seguidas con al menos una acción, contando la actual (o la anterior, si esta
 * semana todavía no registraste nada, para no cortar la racha un lunes temprano).
 */
export function weekStreak(dates: string[], today: string) {
  const weeks = new Set(dates.map(weekStart));
  let w = weekStart(today);
  if (!weeks.has(w)) w = addDays(w, -7);
  let n = 0;
  while (weeks.has(w)) {
    n++;
    w = addDays(w, -7);
  }
  return n;
}

export function addDays(date: string, n: number) {
  return new Date(Date.parse(date + 'T12:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Avance de un reto dentro de sus fechas (0–100 %): con acción, suma cantidades (ej. kg de reciclables);
 * con categoría (unidades distintas), cuenta acciones registradas.
 */
export function challengeProgress(c: { target: number; startDate: string; endDate: string; actionId: string | null; category: string | null }, logs: { actionId: string; category: string; quantity: number; date: string }[]) {
  const inRange = logs.filter((l) => l.date >= c.startDate && l.date <= c.endDate);
  const done = c.actionId
    ? inRange.filter((l) => l.actionId === c.actionId).reduce((a, l) => a + l.quantity, 0)
    : inRange.filter((l) => !c.category || l.category === c.category).length;
  return { done: Math.round(done * 100) / 100, pct: c.target > 0 ? Math.min(100, Math.round((done / c.target) * 100)) : 0 };
}
