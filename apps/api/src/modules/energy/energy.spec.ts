import { laPazDay } from '../../common/time';
import { seeded, stepEms, type EmsInput, type EmsSite } from './ems-engine';
import { evBins, ownEnergyRate, totals } from './energy.service';
import { SimulatedEnergyProvider } from './simulated.provider';

const site: EmsSite = {
  pvKwp: 60,
  bessKwh: 100,
  bessKw: 50,
  gridKw: 80,
  baseKw: 38,
  mode: 'solar',
  reserve: 0.3,
  evFromBess: false,
  exportSurplus: false,
};
const input = (o: Partial<EmsInput> = {}): EmsInput => ({
  site,
  hour: 13,
  dtH: 5 / 60,
  hasSolar: true,
  hasEv: true,
  outage: false,
  evMaxKw: 40,
  evKw: 7,
  rnd: seeded('test'),
  ...o,
});
const st = { soc: 0.62, cloud: 0.9 };

describe('laPazDay', () => {
  it('calcula fecha y minuto local (UTC-4)', () => {
    const d = laPazDay(new Date('2026-12-15T02:30:00Z'));
    expect(d.date).toBe('2026-12-14');
    expect(d.minuteOfDay).toBe(22 * 60 + 30);
    expect(d.start.toISOString()).toBe('2026-12-14T04:00:00.000Z');
  });
});

describe('stepEms', () => {
  it('es determinístico con la misma semilla', () => {
    expect(stepEms(st, input())).toEqual(stepEms(st, input()));
  });

  it('balancea potencias: consumo + EV + carga BESS + excedente = FV + red + descarga', () => {
    for (const hour of [3, 9, 13, 20]) {
      const r = stepEms(st, input({ hour }));
      const used = r.load + r.ev + r.bch + r.exp + r.curt;
      const supplied = r.pv + r.grid + r.bdis + r.uns;
      expect(used).toBeCloseTo(supplied, 6);
    }
  });

  it('sin FV de noche y FV positiva al mediodía', () => {
    expect(stepEms(st, input({ hour: 2 })).pv).toBe(0);
    expect(stepEms(st, input({ hour: 12.5 })).pv).toBeGreaterThan(20);
  });

  it('corte de red: sin importación, EV suspendida y carga no crítica desconectada', () => {
    const r = stepEms(st, input({ hour: 20, outage: true }));
    expect(r.grid).toBe(0);
    expect(r.ev).toBe(0);
    expect(r.evAvailable).toBe(0);
    expect(r.shed).toBeGreaterThan(0);
    expect(r.load).toBeCloseTo(site.baseKw * 0.26, 6);
    expect(r.bdis).toBeGreaterThan(0);
  });

  it('excedente: se inyecta si está permitido, si no se recorta', () => {
    const full = { soc: 1, cloud: 1 };
    const cut = stepEms(full, input({ hour: 12.5, evKw: 0 }));
    expect(cut.exp).toBe(0);
    expect(cut.curt).toBeGreaterThan(0);
    const inj = stepEms(full, input({ hour: 12.5, evKw: 0, site: { ...site, exportSurplus: true } }));
    expect(inj.exp).toBeGreaterThan(0);
    expect(inj.curt).toBe(0);
  });

  it('ahorro en punta: el BESS sólo descarga entre 18 y 23 h', () => {
    const tarifa = { ...site, mode: 'tarifa' as const };
    expect(stepEms(st, input({ hour: 8, site: tarifa })).bdis).toBe(0);
    expect(stepEms(st, input({ hour: 20, site: tarifa })).bdis).toBeGreaterThan(0);
  });

  it('respeta la reserva mínima del BESS', () => {
    const r = stepEms({ soc: 0.3, cloud: 0.9 }, input({ hour: 21 }));
    expect(r.bdis).toBe(0);
  });

  it('disponible para EV: limitado por la política y 0 sin SMART CHARGE', () => {
    expect(stepEms(st, input({ hour: 13 })).evAvailable).toBeLessThanOrEqual(40);
    expect(stepEms(st, input({ hasEv: false })).evAvailable).toBe(0);
  });

  it('sin SMART ENERGY no hay FV ni BESS', () => {
    const r = stepEms(st, input({ hasSolar: false }));
    expect(r.pv).toBe(0);
    expect(r.bdis + r.bch).toBe(0);
    expect(r.state.soc).toBe(0);
  });
});

describe('SimulatedEnergyProvider', () => {
  it('es determinístico para el mismo condominio e instante', async () => {
    const p = new SimulatedEnergyProvider();
    const q = {
      condominiumId: 'c1',
      at: new Date('2026-12-14T17:00:00Z'),
      intervalMin: 5,
      hour: 13,
      site,
      prev: st,
      hasSolar: true,
      hasEv: false,
      outage: false,
      evMaxKw: 0,
      evKw: 0,
    };
    const a = await p.sample(q);
    const b = await p.sample(q);
    expect(a).toEqual(b);
    expect(a.pvW).toBeGreaterThan(0);
  });
});

describe('acumulados del día', () => {
  const row = (o: Partial<Record<string, number>>) => ({
    pvW: 0, loadW: 0, evW: 0, gridW: 0, exportW: 0, curtailW: 0, bessChargeW: 0, bessDischargeW: 0, intervalMin: 60, ...o,
  });

  it('totals integra W × tiempo y calcula autoconsumo y costo', () => {
    const d = totals([row({ pvW: 10000, loadW: 6000, exportW: 2000 }), row({ loadW: 5000, gridW: 5000 })], 80);
    expect(d.pvWh).toBe(10000);
    expect(d.loadWh).toBe(11000);
    expect(d.selfPvWh).toBe(8000);
    expect(d.gridCostCents).toBe(400);
  });

  it('ownEnergyRate = (demanda − red) / demanda', () => {
    expect(ownEnergyRate({ loadWh: 800, evWh: 200, gridWh: 250 })).toBeCloseTo(0.75);
    expect(ownEnergyRate({ loadWh: 0, evWh: 0, gridWh: 0 })).toBe(0);
  });

  it('evBins promedia por sesión y suma entre sesiones por intervalo de 5 min', () => {
    const t0 = Date.parse('2026-12-14T16:00:00Z');
    const at = (s: number) => new Date(t0 + s * 1000);
    const b = evBins([
      { sessionId: 'a', timestamp: at(30), powerW: 6000 },
      { sessionId: 'a', timestamp: at(90), powerW: 8000 },
      { sessionId: 'b', timestamp: at(120), powerW: 3000 },
      { sessionId: 'b', timestamp: at(400), powerW: 4000 },
    ]);
    expect(b.get(t0 + 300_000)).toBe(10000);
    expect(b.get(t0 + 600_000)).toBe(4000);
  });
});
