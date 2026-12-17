import { ageMonths, bookingPrice, canMarkDose, canTransition, DEFAULT_SERVICES, DEFAULT_TIPS, doseSchedule, lpDate, lpInstant, nightsBetween, residentCanCancel, tipApplies, vaccineStatus } from './pets';

describe('Mascotas: reglas portadas de KuraVet', () => {
  it('estado de la vacuna según el refuerzo', () => {
    const today = '2026-12-17';
    expect(vaccineStatus(null, today)).toBe('sin_refuerzo');
    expect(vaccineStatus('2026-12-16', today)).toBe('vencida');
    expect(vaccineStatus('2026-12-17', today)).toBe('por_vencer');
    expect(vaccineStatus('2026-12-24', today)).toBe('por_vencer');
    expect(vaccineStatus('2026-12-25', today)).toBe('al_dia');
  });

  it('máquina de estados de la reserva', () => {
    expect(canTransition('SOLICITADA', 'CONFIRMADA')).toBe(true);
    expect(canTransition('CONFIRMADA', 'EN_CURSO')).toBe(true);
    expect(canTransition('EN_CURSO', 'FINALIZADA')).toBe(true);
    expect(canTransition('SOLICITADA', 'FINALIZADA')).toBe(false);
    expect(canTransition('EN_CURSO', 'CANCELADA')).toBe(false);
    expect(canTransition('FINALIZADA', 'CANCELADA')).toBe(false);
    expect(canTransition('CANCELADA', 'CONFIRMADA')).toBe(false);
    expect(residentCanCancel('CONFIRMADA')).toBe(true);
    expect(residentCanCancel('EN_CURSO')).toBe(false);
  });

  it('el hospedaje cobra por noche (1 a 60)', () => {
    expect(nightsBetween('2026-12-20', '2026-12-23')).toBe(3);
    expect(nightsBetween('2026-12-20', '2026-12-20')).toBeNull();
    expect(nightsBetween('2026-12-20', '2026-12-19')).toBeNull();
    expect(nightsBetween('2026-01-01', '2026-03-15')).toBeNull();
    expect(bookingPrice({ priceCents: 9000, period: 'NOCHE' }, 3)).toBe(27000);
    expect(bookingPrice({ priceCents: 3500, period: 'UNICO' }, null)).toBe(3500);
  });

  it('calendario de dosis y marca desde 2 h antes', () => {
    const start = lpInstant('2026-12-17', '08:00');
    const d = doseSchedule(start, 12, 5);
    expect(d).toHaveLength(10);
    expect(d[1].toISOString()).toBe('2026-12-18T00:00:00.000Z');
    expect(() => doseSchedule(start, 4, 90)).toThrow('máximo');
    expect(canMarkDose(d[1], new Date(d[1].getTime() - 2 * 3_600_000))).toBe(true);
    expect(canMarkDose(d[1], new Date(d[1].getTime() - 2 * 3_600_000 - 1))).toBe(false);
  });

  it('fechas en La Paz', () => {
    expect(lpDate(new Date('2026-12-18T03:59:00Z'))).toBe('2026-12-17');
    expect(lpInstant('2026-12-17', '20:00').toISOString()).toBe('2026-12-18T00:00:00.000Z');
  });

  it('consejos por especie y edad', () => {
    expect(ageMonths('2025-06-20', '2026-12-17')).toBe(17);
    expect(ageMonths(null, '2026-12-17')).toBeNull();
    const cachorro = { species: 'CANINO' as const, minMonths: 0, maxMonths: 12 };
    expect(tipApplies(cachorro, { species: 'CANINO', months: 5 })).toBe(true);
    expect(tipApplies(cachorro, { species: 'CANINO', months: 30 })).toBe(false);
    expect(tipApplies(cachorro, { species: 'FELINO', months: 5 })).toBe(false);
    expect(tipApplies({ species: null, minMonths: null, maxMonths: null }, { species: 'AVE', months: null })).toBe(true);
  });

  it('datos de ejemplo: 20 consejos en voseo y 6 servicios', () => {
    expect(DEFAULT_TIPS).toHaveLength(20);
    expect(DEFAULT_TIPS.every((t) => !/\b(usted|su veterinaria|llévelo|cámbie)\b/i.test(t.body))).toBe(true);
    expect(DEFAULT_SERVICES).toHaveLength(6);
    expect(new Set(DEFAULT_SERVICES.map((s) => s.kind))).toEqual(new Set(['PASEO', 'BANO_CORTE', 'HOSPEDAJE', 'TRANSPORTE']));
  });
});
