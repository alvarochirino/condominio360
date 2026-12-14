import type { EnergyMode, EnergyLive } from '@condominio360/shared';

/** Parámetros del sitio energético. Provisorios hasta el modelo EnergySite de la fase 4. */
export interface EnergySiteConfig {
  /** Potencia FV instalada (kWp). 0 = sin FV. */
  pvKwp: number;
  /** Capacidad del BESS (kWh). 0 = sin BESS. */
  bessKwh: number;
  /** Potencia máxima de carga/descarga del BESS (kW). */
  bessKw: number;
  /** Potencia contratada con la red (kW). */
  gridKw: number;
  /** Carga base del condominio (kW) para el perfil diario. */
  baseKw: number;
  /** Reserva mínima del BESS (0–1). */
  reserve: number;
  mode: EnergyMode;
}

/**
 * Valores de ejemplo tomados del prototipo (Condominio Toborochi, `DEF[0].ems`): 60 kWp, BESS 100 kWh / 50 kW,
 * red 80 kW, base 38 kW, reserva 30 %, modo autoconsumo solar. No son definitivos (CLAUDE.md §6).
 */
export const DEFAULT_SITE: EnergySiteConfig = { pvKwp: 60, bessKwh: 100, bessKw: 50, gridKw: 80, baseKw: 38, reserve: 0.3, mode: 'solar' };

export interface EnergyQuery {
  condominiumId: string;
  /** Fecha local (America/La_Paz) YYYY-MM-DD. */
  date: string;
  /** Minutos transcurridos del día local. */
  minuteOfDay: number;
  hasSolar: boolean;
  hasEv: boolean;
  site: EnergySiteConfig;
  /** Potencia EV real (W) por franja de 15 min del día; índice = franja. */
  evSlotsW: number[];
  /** Potencia EV real ahora (W) y cantidad de sesiones activas. */
  evNowW: number;
  evSessions: number;
}

/**
 * Fuente de datos de FV, BESS, red y consumo. Implementaciones:
 *  - SimulatedEnergyProvider (actual).
 *  - HuaweiFusionSolarProvider (pendiente, fase 4: API Northbound / Modbus TCP).
 */
export interface EnergyProvider {
  readonly source: EnergyLive['source'];
  live(q: EnergyQuery): EnergyLive;
}

export const ENERGY_PROVIDER = Symbol('ENERGY_PROVIDER');
