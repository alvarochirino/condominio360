import type { EnergyMode } from '@condominio360/shared';

/**
 * Motor del EMS: port puro de `step()` de docs/prototipos/admin-v0.1.html (balance de FV, consumo, BESS,
 * red y carga EV en un intervalo). No toca base de datos ni reloj: recibe el estado y devuelve el siguiente.
 * Potencias en kW, energía en kWh, tiempo en horas.
 */

export interface EmsSite {
  pvKwp: number;
  bessKwh: number;
  bessKw: number;
  gridKw: number;
  baseKw: number;
  mode: EnergyMode;
  /** Reserva mínima del BESS, 0–1. */
  reserve: number;
  evFromBess: boolean;
  exportSurplus: boolean;
}

export interface EmsState {
  /** Estado de carga del BESS, 0–1. */
  soc: number;
  /** Nubosidad del proveedor simulado, 0.35–1. */
  cloud: number;
}

export interface EmsInput {
  site: EmsSite;
  /** Hora local del día (0–24). */
  hour: number;
  dtH: number;
  /** SMART ENERGY activo (sin él no hay FV ni BESS). */
  hasSolar: boolean;
  /** SMART CHARGE activo con cargadores. */
  hasEv: boolean;
  outage: boolean;
  /** Límite total EV de las políticas de carga (kW); 0 = sin límite. */
  evMaxKw: number;
  /** Potencia EV medida en los cargadores (kW). */
  evKw: number;
  /** Generador del proveedor simulado (dos valores por intervalo). */
  rnd: () => number;
}

export interface EmsResult {
  pv: number;
  load: number;
  ev: number;
  grid: number;
  exp: number;
  curt: number;
  bch: number;
  bdis: number;
  /** Demanda no abastecida (con la red al límite). */
  uns: number;
  /** Carga no crítica desconectada durante un corte. */
  shed: number;
  /** Potencia disponible para cargadores EV según las reglas. */
  evAvailable: number;
  state: EmsState;
}

export const g = (x: number, m: number, s: number) => Math.exp(-((x - m) ** 2) / (2 * s * s));

/** Generación FV (kW) para una hora y nubosidad. */
export const pvAt = (pvKwp: number, hour: number, cloud: number) => {
  const sun = hour > 6.1 && hour < 18.6 ? Math.sin((Math.PI * (hour - 6.1)) / 12.5) : 0;
  return pvKwp * 0.82 * Math.pow(Math.max(0, sun), 1.2) * cloud;
};

/** Perfil de consumo residencial (kW): picos de mañana, mediodía y noche. */
export const loadAt = (baseKw: number, hour: number, noise: number) =>
  baseKw * (0.42 + 0.3 * g(hour, 7.5, 1.3) + 0.75 * g(hour, 20.3, 1.8) + 0.22 * g(hour, 13, 2.5)) * (0.95 + noise * 0.1);

/** Servicios críticos (bombas, iluminación común, seguridad): 26 % de la carga base. */
export const CRITICAL_SHARE = 0.26;

export function stepEms(prev: EmsState, i: EmsInput): EmsResult {
  const { site: e, dtH, hour } = i;
  const cloud = Math.min(1, Math.max(0.35, prev.cloud + (i.rnd() - 0.5) * 0.1 * Math.sqrt(dtH * 12)));
  const pv = i.hasSolar ? pvAt(e.pvKwp, hour, cloud) : 0;
  const fullLoad = loadAt(e.baseKw, hour, i.rnd());
  const crit = e.baseKw * CRITICAL_SHARE;
  const out = i.outage;
  const load = out ? crit : fullLoad;
  const bk = i.hasSolar ? e.bessKwh : 0;
  let soc = bk ? prev.soc : 0;
  const room = bk ? (1 - soc) * bk : 0;
  const peak = hour >= 18 && hour < 23;
  const canDis = out || e.mode === 'solar' || (e.mode === 'tarifa' && peak);
  const floor = out ? 0.05 : e.reserve;
  const bDisMax = bk && canDis ? Math.min(e.bessKw, (Math.max(0, soc - floor) * bk) / dtH) : 0;
  const bChMax = bk ? Math.min(e.bessKw, room / dtH / 0.95) : 0;
  const gridCap = out ? 0 : e.gridKw;

  // Margen para cargadores EV: lo que queda de red + FV (+ BESS si se permite) después del consumo.
  const bessForEv = e.evFromBess ? bDisMax : 0;
  const evAvailable = out || !i.hasEv ? 0 : Math.min(i.evMaxKw || 999, Math.max(0, gridCap + pv + bessForEv - load));
  // La carga EV es la medida; ante un corte el EMS la suspende.
  const ev = out ? 0 : Math.max(0, i.evKw);

  let net = load + ev - pv;
  let bch = 0;
  let bdis = 0;
  let grid = 0;
  let exp = 0;
  let curt = 0;
  let uns = 0;
  if (net < 0) {
    bch = Math.min(-net, bChMax);
    net += bch;
    if (net < 0) {
      if (e.exportSurplus && !out) exp = -net;
      else curt = -net;
    }
  } else {
    const cover = e.evFromBess || out ? net : Math.min(net, Math.max(0, load - pv));
    bdis = Math.min(cover, bDisMax);
    net -= bdis;
    grid = Math.min(net, gridCap);
    uns = net - grid;
  }
  if (e.mode === 'respaldo' && !out && bk && soc < 0.9) {
    const x = Math.max(0, Math.min(bChMax - bch, gridCap - grid, e.bessKw * 0.4));
    bch += x;
    grid += x;
  }
  if (bk) soc = Math.min(1, Math.max(0, soc + ((bch * 0.95 - bdis / 0.95) * dtH) / bk));

  return { pv, load, ev, grid, exp, curt, bch, bdis, uns, shed: out ? fullLoad - crit : 0, evAvailable, state: { soc, cloud } };
}

/** Generador Park–Miller sembrado con un texto (el mismo algoritmo del prototipo). */
export function seeded(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  let seed = (h % 2147483646) + 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
