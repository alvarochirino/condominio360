import { Injectable } from '@nestjs/common';
import type { EnergyLive, EnergyPoint } from '@condominio360/shared';
import type { EnergyProvider, EnergyQuery } from './energy.provider';

/** Generador pseudoaleatorio de Park–Miller (el mismo del prototipo), sembrado por condominio y día. */
function seeded(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619) >>> 0;
  let seed = (h % 2147483646) + 1;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const g = (x: number, m: number, s: number) => Math.exp(-((x - m) ** 2) / (2 * s * s));

/**
 * Proveedor simulado: port del motor `step()` de docs/prototipos/admin-v0.1.html (curva solar con nubosidad,
 * perfil de consumo residencial, BESS y red). Es determinístico para un condominio y una fecha, así que la curva
 * del día no cambia entre consultas. La carga EV no se simula: llega de las sesiones reales.
 */
@Injectable()
export class SimulatedEnergyProvider implements EnergyProvider {
  readonly source = 'simulado' as const;

  live(q: EnergyQuery): EnergyLive {
    const { site } = q;
    const rnd = seeded(`${q.condominiumId}|${q.date}`);
    const pvKwp = q.hasSolar ? site.pvKwp : 0;
    const bk = q.hasSolar ? site.bessKwh : 0;
    const dtH = 0.25;
    const lastSlot = Math.min(95, Math.floor(q.minuteOfDay / 15));

    let cloud = 0.9;
    let soc = bk ? 0.62 : 0;
    const hist: EnergyPoint[] = [];
    const day = { pvWh: 0, loadWh: 0, evWh: 0, gridWh: 0 };
    let now = { pvW: 0, loadW: 0, evW: 0, gridW: 0, exportW: 0, bessChargeW: 0, bessDischargeW: 0 };

    for (let slot = 0; slot <= lastSlot; slot++) {
      const hour = slot / 4;
      cloud = Math.min(1, Math.max(0.35, cloud + (rnd() - 0.5) * 0.1 * Math.sqrt(dtH * 12)));
      const sun = hour > 6.1 && hour < 18.6 ? Math.sin((Math.PI * (hour - 6.1)) / 12.5) : 0;
      const pv = pvKwp * 0.82 * Math.pow(Math.max(0, sun), 1.2) * cloud;
      const load = site.baseKw * (0.42 + 0.3 * g(hour, 7.5, 1.3) + 0.75 * g(hour, 20.3, 1.8) + 0.22 * g(hour, 13, 2.5)) * (0.95 + rnd() * 0.1);
      const ev = (slot === lastSlot ? q.evNowW : (q.evSlotsW[slot] ?? 0)) / 1000;

      const peak = hour >= 18 && hour < 23;
      const canDis = site.mode === 'solar' || (site.mode === 'tarifa' && peak);
      const bDisMax = bk && canDis ? Math.min(site.bessKw, (Math.max(0, soc - site.reserve) * bk) / dtH) : 0;
      const bChMax = bk ? Math.min(site.bessKw, ((1 - soc) * bk) / dtH / 0.95) : 0;

      let net = load + ev - pv;
      let bch = 0;
      let bdis = 0;
      let grid = 0;
      if (net < 0) {
        bch = Math.min(-net, bChMax);
        // Sin exportación a la red (opción por defecto del prototipo): el excedente se recorta.
      } else {
        const cover = Math.min(net, Math.max(0, load - pv)); // el BESS no alimenta cargadores EV por defecto
        bdis = Math.min(cover, bDisMax);
        net -= bdis;
        grid = Math.min(net, site.gridKw);
      }
      if (site.mode === 'respaldo' && bk && soc < 0.9) {
        const x = Math.max(0, Math.min(bChMax - bch, site.gridKw - grid, site.bessKw * 0.4));
        bch += x;
        grid += x;
      }
      if (bk) soc = Math.min(1, Math.max(0, soc + ((bch * 0.95 - bdis / 0.95) * dtH) / bk));

      day.pvWh += pv * dtH * 1000;
      day.loadWh += load * dtH * 1000;
      day.evWh += ev * dtH * 1000;
      day.gridWh += grid * dtH * 1000;
      hist.push({ h: hour, pvW: Math.round(pv * 1000), loadW: Math.round(load * 1000), evW: Math.round(ev * 1000), gridW: Math.round(grid * 1000), socPct: bk ? Math.round(soc * 1000) / 10 : null });
      now = { pvW: pv * 1000, loadW: load * 1000, evW: ev * 1000, gridW: grid * 1000, exportW: 0, bessChargeW: bch * 1000, bessDischargeW: bdis * 1000 };
    }

    const r = (v: number) => Math.round(v);
    return {
      source: this.source,
      date: q.date,
      hasSolar: q.hasSolar,
      hasBess: bk > 0,
      hasEv: q.hasEv,
      mode: site.mode,
      outage: false,
      gridLimitW: site.gridKw * 1000,
      now: {
        pvW: r(now.pvW),
        loadW: r(now.loadW),
        evW: r(now.evW),
        gridW: r(now.gridW),
        exportW: r(now.exportW),
        bessChargeW: r(now.bessChargeW),
        bessDischargeW: r(now.bessDischargeW),
        socPct: bk ? Math.round(soc * 1000) / 10 : null,
        evSessions: q.evSessions,
      },
      day: { pvWh: r(day.pvWh), loadWh: r(day.loadWh), evWh: r(day.evWh), gridWh: r(day.gridWh) },
      hist,
    };
  }
}
