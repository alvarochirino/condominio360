import { avgMinutes, bucketByDay, collectionRate, lastDays, lastPeriods } from './analytics.controller';

describe('indicadores', () => {
  it('collectionRate: cobrado / emitido, tope 100 % y 0 sin emisión', () => {
    expect(collectionRate(1000, 750)).toBe(0.75);
    expect(collectionRate(1000, 1200)).toBe(1);
    expect(collectionRate(0, 500)).toBe(0);
  });

  it('avgMinutes promedia sólo sesiones cerradas', () => {
    const t = (m: number) => new Date(Date.UTC(2026, 11, 14, 12, m));
    expect(avgMinutes([{ startedAt: t(0), endedAt: t(30) }, { startedAt: t(0), endedAt: t(90) }, { startedAt: t(5), endedAt: null }])).toBe(60);
    expect(avgMinutes([])).toBeNull();
  });

  it('lastPeriods cruza el año y termina en el período actual', () => {
    expect(lastPeriods('2027-02', 4)).toEqual(['2026-11', '2026-12', '2027-01', '2027-02']);
  });

  it('lastDays usa el día de La Paz y bucketByDay agrupa por ese día', () => {
    // 02:00 UTC del 18 = 22:00 del 17 en La Paz.
    const now = new Date('2026-12-18T02:00:00Z');
    const days = lastDays(now, 3);
    expect(days).toEqual(['2026-12-15', '2026-12-16', '2026-12-17']);
    const rows = [{ at: now }, { at: new Date('2026-12-16T15:00:00Z') }, { at: new Date('2026-12-01T12:00:00Z') }, { at: null }];
    const m = bucketByDay(days, rows, (r) => r.at);
    expect(m.get('2026-12-17')).toHaveLength(1);
    expect(m.get('2026-12-16')).toHaveLength(1);
    expect(m.get('2026-12-15')).toHaveLength(0);
  });
});
