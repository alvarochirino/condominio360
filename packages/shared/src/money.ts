/**
 * Importes en centavos de boliviano (Int) y energía en Wh (Int).
 */

export function formatBs(cents: number): string {
  const value = cents / 100;
  return (
    'Bs ' +
    value.toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  );
}

export function whToKwh(wh: number, decimals = 2): number {
  const f = 10 ** decimals;
  return Math.round((wh / 1000) * f) / f;
}

export function kwhToWh(kwh: number): number {
  return Math.round(kwh * 1000);
}

/** Costo en centavos de una cantidad de Wh a una tarifa expresada en centavos por kWh. */
export function energyCostCents(wh: number, centsPerKwh: number): number {
  return Math.round((wh * centsPerKwh) / 1000);
}

export interface ChargeEstimateInput {
  /** Capacidad útil de la batería en kWh. */
  batteryKwh: number;
  /** Estado de carga actual, 0–100. */
  currentSoc: number;
  /** Objetivo de carga, normalmente 80 o 100. */
  targetSoc: number;
  /** Potencia máxima del conector en kW. */
  connectorKw: number;
  /** Potencia máxima que acepta el vehículo en kW (AC a bordo). */
  vehicleMaxKw?: number;
  /** Tarifa en centavos por kWh. */
  centsPerKwh: number;
  /** Eficiencia de carga (pérdidas), por defecto 0,9. */
  efficiency?: number;
}

export interface ChargeEstimate {
  energyWh: number;
  minutes: number;
  costCents: number;
  effectiveKw: number;
}

/**
 * Estimación de energía, tiempo y costo de una carga. Aproximación lineal hasta el 80 %
 * y potencia reducida a la mitad entre 80 % y 100 % (curva típica de carga).
 */
export function estimateCharge(input: ChargeEstimateInput): ChargeEstimate {
  const eff = input.efficiency ?? 0.9;
  const effectiveKw = Math.min(input.connectorKw, input.vehicleMaxKw ?? input.connectorKw);
  const from = Math.max(0, Math.min(100, input.currentSoc));
  const to = Math.max(from, Math.min(100, input.targetSoc));

  const fastPart = Math.max(0, Math.min(to, 80) - from);
  const slowPart = Math.max(0, to - Math.max(from, 80));

  const batteryWhFast = (input.batteryKwh * 1000 * fastPart) / 100;
  const batteryWhSlow = (input.batteryKwh * 1000 * slowPart) / 100;
  const gridWh = (batteryWhFast + batteryWhSlow) / eff;

  const hours =
    effectiveKw > 0
      ? batteryWhFast / eff / 1000 / effectiveKw + batteryWhSlow / eff / 1000 / (effectiveKw / 2)
      : 0;

  const energyWh = Math.round(gridWh);
  return {
    energyWh,
    minutes: Math.round(hours * 60),
    costCents: energyCostCents(energyWh, input.centsPerKwh),
    effectiveKw,
  };
}

/**
 * Física simplificada de carga del prototipo de la app (`pw` y `est`): hasta el 80 % entra la potencia
 * completa (mínimo entre vehículo y cargador); después el vehículo la baja para cuidar la batería.
 * Se usa para «Llega al 80 % en…», «Del 80 % al 100 %» y las estimaciones de «Cargar ahora» y «Reservar».
 */
export function chargePowerKw(vehicleKw: number, chargerKw: number, soc: number): number {
  const p = Math.min(vehicleKw, chargerKw);
  return soc <= 0.8 ? p : p * Math.max(0.3, 1 - (soc - 0.8) * 3.5);
}

/** Minutos y kWh para ir de `fromSoc` a `toSoc` (fracciones 0–1), paso de 1 minuto como el prototipo. */
export function chargeTime(input: { batteryKwh: number; vehicleKw: number; chargerKw: number; fromSoc: number; toSoc: number }): { minutes: number; kwh: number } {
  let s = input.fromSoc;
  let m = 0;
  let k = 0;
  while (s < input.toSoc && m < 2000) {
    const e = chargePowerKw(input.vehicleKw, input.chargerKw, s) / 60;
    k += e;
    s += (e * 0.92) / input.batteryKwh;
    m++;
  }
  return { minutes: m, kwh: Math.round(k * 100) / 100 };
}
