/** Lectura de MeterValues OCPP 1.6 → valores normalizados en Wh, W y %. */

export interface SampledValue {
  value: string;
  measurand?: string;
  unit?: string;
  context?: string;
  phase?: string;
}

export interface MeterValue {
  timestamp: string;
  sampledValue: SampledValue[];
}

export interface Reading {
  energyWh?: number;
  powerW?: number;
  soc?: number;
  timestamp?: string;
}

export function parseMeterValues(meterValue: MeterValue[]): Reading {
  const out: Reading = {};
  for (const mv of meterValue ?? []) {
    out.timestamp = mv.timestamp;
    for (const sv of mv.sampledValue ?? []) {
      if (sv.phase) continue; // se usan los totales, no los valores por fase
      const n = Number(sv.value);
      if (!Number.isFinite(n)) continue;
      const measurand = sv.measurand ?? 'Energy.Active.Import.Register';
      if (measurand === 'Energy.Active.Import.Register') {
        out.energyWh = Math.round(sv.unit === 'kWh' ? n * 1000 : n);
      } else if (measurand === 'Power.Active.Import') {
        out.powerW = Math.round(sv.unit === 'kW' ? n * 1000 : n);
      } else if (measurand === 'SoC') {
        out.soc = Math.round(n);
      }
    }
  }
  return out;
}
