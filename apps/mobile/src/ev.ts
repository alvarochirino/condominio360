import { chargePowerKw, chargeTime, type ChargeBilling, type ChargeSession, type Charger, type Vehicle, type VehicleKind } from '@condominio360/shared';

/** `payLabel(p)` del prototipo, con las formas de cobro de la API. */
export const PAY_LABEL: Record<ChargeBilling, string> = {
  WALLET: 'Bolsa prepagada',
  EXPENSAS: 'A mi cuenta de expensas',
  QR_AL_TERMINAR: 'QR al terminar',
  TARJETA_AL_TERMINAR: 'Tarjeta al terminar',
};

/** Vehículo típico cuando la unidad no registró uno (misma capacidad que usa la API para estimar). */
const DEFAULT_VEHICLE: Record<VehicleKind, Omit<Vehicle, 'id' | 'unitId'>> = {
  AUTO: { kind: 'AUTO', name: 'Tu auto', plate: '—', batteryKwh: 60, maxKw: 11 },
  MOTO: { kind: 'MOTO', name: 'Tu moto', plate: '—', batteryKwh: 4, maxKw: 2.2 },
};

export function vehicleOf(kind: VehicleKind, list: Vehicle[] | undefined): Omit<Vehicle, 'id' | 'unitId'> {
  return list?.find((v) => v.kind === kind) ?? DEFAULT_VEHICLE[kind];
}

/** Potencia máxima de un cargador (la de su primer conector). */
export const chargerKw = (c: Pick<Charger, 'connectors' | 'maxPowerKw'> | undefined) => c?.connectors[0]?.maxPowerKw ?? c?.maxPowerKw ?? 7;

/**
 * Batería de la sesión (0–1). Si el cargador no informa el SoC, se estima con la batería inicial y la
 * energía entregada (rendimiento 0,92 como el prototipo).
 */
export function sessionSoc(s: ChargeSession, batteryKwh: number): number {
  if (s.soc !== null) return s.soc / 100;
  const start = (s.startSoc ?? 30) / 100;
  return Math.min(1, start + (s.energyWh / 1000) * 0.92 / (s.batteryKwh ?? batteryKwh));
}

/** Potencia actual (kW): la medida o la del modelo del prototipo. */
export function sessionKw(s: ChargeSession, vehicleKw: number, chargerKwMax: number, soc: number): number {
  if (s.powerW !== null && s.status === 'ACTIVE') return s.powerW / 1000;
  return chargePowerKw(vehicleKw, chargerKwMax, soc);
}

export function eta(batteryKwh: number, vehicleKw: number, chargerKwMax: number, from: number, to: number) {
  return chargeTime({ batteryKwh, vehicleKw, chargerKw: chargerKwMax, fromSoc: from, toSoc: to });
}
