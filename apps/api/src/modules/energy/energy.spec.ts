import { laPazDay } from '../../common/time';
import { evSlots } from './energy.controller';
import { DEFAULT_SITE, type EnergyQuery } from './energy.provider';
import { SimulatedEnergyProvider } from './simulated.provider';

const base: EnergyQuery = {
  condominiumId: 'c1',
  date: '2026-12-14',
  minuteOfDay: 13 * 60,
  hasSolar: true,
  hasEv: true,
  site: DEFAULT_SITE,
  evSlotsW: new Array(96).fill(0),
  evNowW: 7000,
  evSessions: 1,
};

describe('laPazDay', () => {
  it('calcula fecha y minuto local (UTC-4)', () => {
    const d = laPazDay(new Date('2026-12-15T02:30:00Z'));
    expect(d.date).toBe('2026-12-14');
    expect(d.minuteOfDay).toBe(22 * 60 + 30);
    expect(d.start.toISOString()).toBe('2026-12-14T04:00:00.000Z');
  });
});

describe('evSlots', () => {
  it('promedia por sesión y suma entre sesiones en franjas de 15 min', () => {
    const start = new Date('2026-12-14T04:00:00Z');
    const at = (min: number) => new Date(start.getTime() + min * 60_000);
    const s = evSlots(
      [
        { sessionId: 'a', timestamp: at(1), powerW: 6000 },
        { sessionId: 'a', timestamp: at(5), powerW: 8000 },
        { sessionId: 'b', timestamp: at(10), powerW: 3000 },
        { sessionId: 'b', timestamp: at(20), powerW: 4000 },
      ],
      start,
    );
    expect(s[0]).toBe(10000);
    expect(s[1]).toBe(4000);
    expect(s).toHaveLength(96);
  });
});

describe('SimulatedEnergyProvider', () => {
  const p = new SimulatedEnergyProvider();

  it('es determinístico para el mismo condominio y día', () => {
    expect(p.live(base)).toEqual(p.live(base));
  });

  it('genera una muestra cada 15 min hasta la hora actual y usa la carga EV real', () => {
    const r = p.live(base);
    expect(r.hist).toHaveLength(13 * 4 + 1);
    expect(r.now.evW).toBe(7000);
    expect(r.source).toBe('simulado');
  });

  it('produce solar al mediodía y nada de noche', () => {
    const r = p.live({ ...base, minuteOfDay: 23 * 60 + 59 });
    expect(r.hist.find((x) => x.h === 12)!.pvW).toBeGreaterThan(10000);
    expect(r.hist.find((x) => x.h === 2)!.pvW).toBe(0);
  });

  it('respeta el balance: red = demanda − FV − descarga BESS + carga BESS (sin exportación)', () => {
    const r = p.live(base);
    const n = r.now;
    expect(n.gridW).toBeGreaterThanOrEqual(0);
    expect(n.gridW).toBeLessThanOrEqual(r.gridLimitW);
    if (n.gridW > 0) expect(Math.abs(n.loadW + n.evW - n.pvW - n.bessDischargeW + n.bessChargeW - n.gridW)).toBeLessThan(5);
  });

  it('sin módulo de energía no hay FV ni BESS y la red cubre todo', () => {
    const r = p.live({ ...base, hasSolar: false });
    expect(r.hasSolar).toBe(false);
    expect(r.hasBess).toBe(false);
    expect(r.now.socPct).toBeNull();
    expect(Math.abs(r.now.gridW - (r.now.loadW + r.now.evW))).toBeLessThanOrEqual(1);
  });
});
