import { Injectable } from '@nestjs/common';
import { seeded, stepEms } from './ems-engine';
import type { EnergyProvider, EnergySample, SampleQuery } from './energy.provider';

/**
 * Proveedor simulado: port del motor `step()` del prototipo admin. Es determinístico por condominio e intervalo
 * (la nubosidad y el ruido del consumo salen de un generador sembrado con el instante), así que regenerar un día
 * da la misma curva. La carga EV no se inventa: llega medida por los cargadores (sesiones reales de SMART CHARGE).
 */
@Injectable()
export class SimulatedEnergyProvider implements EnergyProvider {
  readonly source = 'simulado' as const;

  async sample(q: SampleQuery): Promise<EnergySample> {
    const r = stepEms(q.prev, {
      site: q.site,
      hour: q.hour,
      dtH: q.intervalMin / 60,
      hasSolar: q.hasSolar,
      hasEv: q.hasEv,
      outage: q.outage,
      evMaxKw: q.evMaxKw,
      evKw: q.evKw,
      rnd: seeded(`${q.condominiumId}|${q.at.toISOString()}`),
    });
    const w = (kw: number) => Math.round(kw * 1000);
    const hasBess = q.hasSolar && q.site.bessKwh > 0;
    return {
      pvW: w(r.pv),
      loadW: w(r.load),
      evW: w(r.ev),
      gridW: w(r.grid),
      exportW: w(r.exp),
      curtailW: w(r.curt),
      bessChargeW: w(r.bch),
      bessDischargeW: w(r.bdis),
      socPct: hasBess ? Math.round(r.state.soc * 1000) / 10 : null,
      shedW: w(r.shed),
      evAvailableW: w(r.evAvailable),
      state: r.state,
    };
  }
}
