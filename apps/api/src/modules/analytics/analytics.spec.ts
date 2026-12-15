import { avgMinutes, collectionRate } from './analytics.controller';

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
});
