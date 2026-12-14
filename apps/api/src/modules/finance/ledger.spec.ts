import { conceptInPeriod, inMora, periodTotals, prorate, unitState, type LedgerCharge } from './ledger';

describe('prorate (cuota extraordinaria por coeficiente)', () => {
  it('reparte según el coeficiente y la suma es exactamente el total', () => {
    const units = [
      { id: 'C-01', coefficient: 0.5 },
      { id: 'C-02', coefficient: 0.3 },
      { id: 'C-03', coefficient: 0.2 },
    ];
    const r = prorate(1_800_000, units);
    expect(r).toEqual([
      { unitId: 'C-01', amountCents: 900_000 },
      { unitId: 'C-02', amountCents: 540_000 },
      { unitId: 'C-03', amountCents: 360_000 },
    ]);
  });

  it('asigna los centavos del redondeo por mayor resto', () => {
    const units = [1, 2, 3].map((i) => ({ id: `U${i}`, coefficient: 1 / 3 }));
    const r = prorate(100, units);
    expect(r.map((x) => x.amountCents)).toEqual([34, 33, 33]);
    expect(r.reduce((s, x) => s + x.amountCents, 0)).toBe(100);
  });

  it('normaliza coeficientes que no suman 1', () => {
    const r = prorate(1000, [
      { id: 'A', coefficient: 0.02 },
      { id: 'B', coefficient: 0.06 },
    ]);
    expect(r.map((x) => x.amountCents)).toEqual([250, 750]);
  });

  it('con coeficientes en cero reparte en partes iguales', () => {
    const r = prorate(10, [
      { id: 'A', coefficient: 0 },
      { id: 'B', coefficient: 0 },
    ]);
    expect(r.map((x) => x.amountCents)).toEqual([5, 5]);
  });

  it('suma exacta con 36 casas de superficies distintas', () => {
    const areas = Array.from({ length: 36 }, (_, i) => 180 + ((i * 37) % 140));
    const tot = areas.reduce((a, b) => a + b, 0);
    const units = areas.map((a, i) => ({ id: `C-${i + 1}`, coefficient: Number((a / tot).toFixed(6)) }));
    const r = prorate(1_800_000, units);
    expect(r.reduce((s, x) => s + x.amountCents, 0)).toBe(1_800_000);
    // la casa más grande paga más que la más chica
    const big = areas.indexOf(Math.max(...areas));
    const small = areas.indexOf(Math.min(...areas));
    expect(r[big].amountCents).toBeGreaterThan(r[small].amountCents);
  });

  it('rechaza totales inválidos', () => {
    expect(() => prorate(0, [{ id: 'A', coefficient: 1 }])).toThrow();
    expect(() => prorate(10.5, [{ id: 'A', coefficient: 1 }])).toThrow();
  });
});

describe('agregados por concepto del período', () => {
  const nov = new Date('2026-11-15T15:00:00Z');
  const oct = new Date('2026-10-20T15:00:00Z');
  const c = (p: Partial<LedgerCharge>): LedgerCharge => ({
    unitId: 'C-07',
    type: 'EXPENSA',
    period: null,
    amountCents: 1000,
    paidCents: 0,
    createdAt: nov,
    ...p,
  });

  it('clasifica cada cargo en su concepto', () => {
    expect(conceptInPeriod(c({ period: '2026-11' }), '2026-11')).toBe('expensa');
    expect(conceptInPeriod(c({ period: '2026-10' }), '2026-11')).toBeNull();
    expect(conceptInPeriod(c({ type: 'EXTRAORDINARIA', period: '2026-11-X1' }), '2026-11')).toBe('extra');
    expect(conceptInPeriod(c({ type: 'EV_CHARGING', period: null }), '2026-11')).toBe('ev');
    expect(conceptInPeriod(c({ type: 'ENERGY_PACK', period: null }), '2026-11')).toBe('ev');
    expect(conceptInPeriod(c({ type: 'RESERVA', period: 'RES-1' }), '2026-11')).toBe('reserva');
    expect(conceptInPeriod(c({ type: 'RESERVA', period: 'RES-1', createdAt: oct }), '2026-11')).toBeNull();
    expect(conceptInPeriod(c({ type: 'MULTA' }), '2026-11')).toBe('otro');
  });

  it('el primer día del mes en La Paz pertenece al mes aunque en UTC sea otro', () => {
    // 2026-12-01 02:00 UTC = 2026-11-30 22:00 en La Paz
    expect(conceptInPeriod(c({ type: 'RESERVA', createdAt: new Date('2026-12-01T02:00:00Z') }), '2026-11')).toBe('reserva');
  });

  it('suma emitido, cobrado, conceptos y cargos por unidad', () => {
    const t = periodTotals(
      [
        c({ period: '2026-11', amountCents: 150_000, paidCents: 150_000 }),
        c({ unitId: 'C-08', period: '2026-11', amountCents: 150_000 }),
        c({ type: 'EXTRAORDINARIA', period: '2026-11-X1', amountCents: 50_000, paidCents: 10_000 }),
        c({ type: 'EV_CHARGING', amountCents: 3_000 }),
        c({ type: 'RESERVA', period: 'RES-1', amountCents: 15_000 }),
        c({ period: '2026-10', amountCents: 150_000, createdAt: oct }),
      ],
      '2026-11',
    );
    expect(t.byConcept).toEqual({ expensa: 300_000, extra: 50_000, ev: 3_000, reserva: 15_000 });
    expect(t.emitted).toBe(350_000);
    expect(t.collected).toBe(160_000);
    expect(t.perUnit.get('C-07')).toBe(150_000 + 50_000 + 3_000 + 15_000);
    expect(t.perUnit.get('C-08')).toBe(150_000);
  });

  it('mora = deuda de períodos anteriores (con tolerancia de Bs 0,50)', () => {
    expect(inMora(150_000, 150_000)).toBe(false);
    expect(inMora(300_000, 150_000)).toBe(true);
    expect(inMora(150_040, 150_000)).toBe(false);
    expect(unitState(0, 150_000)).toBe('ok');
    expect(unitState(150_000, 150_000)).toBe('pendiente');
    expect(unitState(300_000, 150_000)).toBe('mora');
  });
});
