import type { EmsSite, EmsState } from './ems-engine';

/** Consulta de un intervalo del EMS (por defecto, 5 minutos). */
export interface SampleQuery {
  condominiumId: string;
  /** Fin del intervalo (UTC). */
  at: Date;
  intervalMin: number;
  /** Hora local de La Paz al fin del intervalo (0–24). */
  hour: number;
  site: EmsSite;
  hasSolar: boolean;
  hasEv: boolean;
  outage: boolean;
  /** Límite total EV de las políticas de carga (kW). */
  evMaxKw: number;
  /** Potencia EV medida por los cargadores en el intervalo (kW). */
  evKw: number;
  /** Estado al inicio del intervalo. */
  prev: EmsState;
}

/** Potencias medias del intervalo (W) y estado al cierre: lo que se guarda como EnergyReading. */
export interface EnergySample {
  pvW: number;
  loadW: number;
  evW: number;
  gridW: number;
  exportW: number;
  curtailW: number;
  bessChargeW: number;
  bessDischargeW: number;
  socPct: number | null;
  shedW: number;
  evAvailableW: number;
  state: EmsState;
}

/**
 * Fuente de datos de FV, BESS, red y consumo del condominio. Implementaciones:
 *  - SimulatedEnergyProvider: reproduce la lógica del prototipo (curva solar, consumo, BESS, red, EV, modos, corte).
 *  - HuaweiFusionSolarProvider: pendiente de integración (ver huawei.provider.ts).
 */
export interface EnergyProvider {
  readonly source: 'simulado' | 'huawei';
  sample(q: SampleQuery): Promise<EnergySample>;
}

export const ENERGY_PROVIDER = Symbol('ENERGY_PROVIDER');

/** Condominio sin EnergySite: sin FV ni BESS, red de 80 kW y carga base de ejemplo. */
export const NO_SITE: EmsSite = {
  pvKwp: 0,
  bessKwh: 0,
  bessKw: 0,
  gridKw: 80,
  baseKw: 38,
  mode: 'solar',
  reserve: 0.3,
  evFromBess: false,
  exportSurplus: false,
};
