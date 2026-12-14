import type { ChargeType } from '@prisma/client';
import { periodRange } from '../../common/time';

/**
 * Reglas puras del libro de cada unidad (prototipo admin: `cobranza`, `curCharges`, `inMora`, `fExtra`).
 * El servicio junta los datos de la base y acá sólo se calcula.
 */

export type Concept = 'expensa' | 'extra' | 'ev' | 'reserva';

export interface LedgerCharge {
  unitId: string;
  type: ChargeType;
  period: string | null;
  amountCents: number;
  paidCents: number;
  createdAt: Date;
}

/** Código de período de una cuota extraordinaria: "2026-11-X1", "2026-11-X2"… (único por unidad y tipo). */
export const extraordinaryPeriod = (period: string, n: number) => `${period}-X${n}`;

/**
 * A qué concepto del período P pertenece un cargo, o null si no es del período.
 * Expensas y cuotas extraordinarias van por su código de período; energía EV, packs, reservas y
 * otros cargos, por la fecha de creación dentro del mes P (hora de La Paz).
 */
export function conceptInPeriod(c: LedgerCharge, period: string): Concept | 'otro' | null {
  if (c.type === 'EXPENSA') return c.period === period ? 'expensa' : null;
  if (c.type === 'EXTRAORDINARIA') return c.period?.startsWith(`${period}-X`) ? 'extra' : null;
  const { from, to } = periodRange(period);
  if (c.createdAt < from || c.createdAt >= to) return null;
  if (c.type === 'EV_CHARGING' || c.type === 'ENERGY_PACK') return 'ev';
  if (c.type === 'RESERVA') return 'reserva';
  return 'otro';
}

/** Totales por concepto del período y cargos del período por unidad (`curCharges`). */
export function periodTotals(charges: LedgerCharge[], period: string) {
  const byConcept: Record<Concept, number> = { expensa: 0, extra: 0, ev: 0, reserva: 0 };
  const perUnit = new Map<string, number>();
  let emitted = 0;
  let collected = 0;
  for (const c of charges) {
    const k = conceptInPeriod(c, period);
    if (!k) continue;
    perUnit.set(c.unitId, (perUnit.get(c.unitId) ?? 0) + c.amountCents);
    if (k === 'otro') continue;
    byConcept[k] += c.amountCents;
    if (k === 'expensa' || k === 'extra') {
      emitted += c.amountCents;
      collected += c.paidCents;
    }
  }
  return { byConcept, perUnit, emitted, collected };
}

/** Tolerancia del prototipo (Bs 0,50): debajo de eso no se considera deuda. */
export const TOLERANCE_CENTS = 50;

/** En mora = el saldo supera lo cargado en el período activo, es decir, debe períodos anteriores. */
export const inMora = (balanceCents: number, periodChargesCents: number) =>
  balanceCents - periodChargesCents > TOLERANCE_CENTS;

/** Estado de la columna "Estado" de Copropietarios. */
export function unitState(balanceCents: number, periodChargesCents: number): 'mora' | 'pendiente' | 'ok' {
  if (inMora(balanceCents, periodChargesCents)) return 'mora';
  return balanceCents > TOLERANCE_CENTS ? 'pendiente' : 'ok';
}

/**
 * Prorratea un importe entre unidades según su coeficiente de copropiedad.
 * Los coeficientes se normalizan (por si no suman exactamente 1) y los centavos sobrantes del redondeo
 * se asignan por mayor resto, de modo que la suma de las cuotas es exactamente el total.
 * Si ningún coeficiente es positivo, se reparte en partes iguales.
 */
export function prorate(totalCents: number, units: { id: string; coefficient: number }[]) {
  if (!Number.isInteger(totalCents) || totalCents <= 0) throw new Error('El total debe ser un entero positivo de centavos');
  if (units.length === 0) return [];
  const coef = units.map((u) => (Number.isFinite(u.coefficient) && u.coefficient > 0 ? u.coefficient : 0));
  const sum = coef.reduce((a, b) => a + b, 0);
  const raw = coef.map((c) => (sum > 0 ? (c / sum) * totalCents : totalCents / units.length));
  const base = raw.map(Math.floor);
  let rest = totalCents - base.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, frac: r - base[i] })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const { i } of order) {
    if (rest <= 0) break;
    base[i]++;
    rest--;
  }
  return units.map((u, i) => ({ unitId: u.id, amountCents: base[i] }));
}
