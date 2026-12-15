import { allocatePower, canStartAnother, DEFAULT_POLICY, exceedsMaxDuration, idleFee, requestKw, reservationExpiry } from './charging-policy';

const t0 = new Date('2026-12-15T14:00:00Z');
const plus = (min: number) => new Date(t0.getTime() + min * 60_000);

describe('duración máxima', () => {
  it('detiene al alcanzar el límite', () => {
    expect(exceedsMaxDuration(t0, plus(479), { maxSessionMinutes: 480 })).toBe(false);
    expect(exceedsMaxDuration(t0, plus(480), { maxSessionMinutes: 480 })).toBe(true);
  });
  it('sin límite o sin inicio no detiene', () => {
    expect(exceedsMaxDuration(t0, plus(10_000), { maxSessionMinutes: null })).toBe(false);
    expect(exceedsMaxDuration(t0, plus(10_000), { maxSessionMinutes: 0 })).toBe(false);
    expect(exceedsMaxDuration(null, plus(10_000), { maxSessionMinutes: 60 })).toBe(false);
  });
});

describe('tolerancia de reserva', () => {
  it('vence tantos minutos después del inicio como indique la política', () => {
    expect(reservationExpiry(t0, { reservationGraceMinutes: 15 })).toEqual(plus(15));
    expect(reservationExpiry(t0, { reservationGraceMinutes: 0 })).toEqual(t0);
    expect(reservationExpiry(t0, { reservationGraceMinutes: -5 })).toEqual(t0);
  });
});

describe('tarifa por ocupación después de terminar', () => {
  const p = { idleFeeCentsPerHour: 1200, idleGraceMinutes: 15 };
  it('dentro de la tolerancia no se cobra', () => {
    expect(idleFee(t0, plus(15), p)).toEqual({ minutes: 15, billableMinutes: 0, cents: 0 });
  });
  it('cobra sólo los minutos que exceden la tolerancia, prorrateando la hora', () => {
    // 45 min de ocupación − 15 de tolerancia = 30 min → media hora de Bs 12 = Bs 6
    expect(idleFee(t0, plus(45), p)).toEqual({ minutes: 45, billableMinutes: 30, cents: 600 });
    expect(idleFee(t0, plus(75), p).cents).toBe(1200);
  });
  it('con tarifa cero informa los minutos pero no cobra', () => {
    expect(idleFee(t0, plus(120), { idleFeeCentsPerHour: 0, idleGraceMinutes: 15 })).toEqual({ minutes: 120, billableMinutes: 105, cents: 0 });
  });
  it('ignora segundos sueltos y relojes desordenados', () => {
    expect(idleFee(t0, new Date(t0.getTime() + 59_000), p).minutes).toBe(0);
    expect(idleFee(plus(10), t0, p)).toEqual({ minutes: 0, billableMinutes: 0, cents: 0 });
  });
});

describe('máximo de sesiones por unidad', () => {
  it('respeta el máximo configurado', () => {
    expect(canStartAnother(0, { maxActiveSessionsPerUnit: 1 })).toBe(true);
    expect(canStartAnother(1, { maxActiveSessionsPerUnit: 1 })).toBe(false);
    expect(canStartAnother(1, { maxActiveSessionsPerUnit: 2 })).toBe(true);
  });
  it('nunca menos de una sesión', () => {
    expect(canStartAnother(0, { maxActiveSessionsPerUnit: 0 })).toBe(true);
  });
  it('valores por defecto de ejemplo', () => {
    expect(DEFAULT_POLICY.maxActiveSessionsPerUnit).toBe(1);
    expect(DEFAULT_POLICY.reservationGraceMinutes).toBe(15);
  });
});

describe('asignación de potencia', () => {
  const reqs = [
    { id: 'a', requestKw: 7, priority: 1, startedAt: 1 },
    { id: 'b', requestKw: 7, priority: 1, startedAt: 2 },
    { id: 'c', requestKw: 22, priority: 2, startedAt: 3 },
  ];
  it('por prioridad y orden de llegada', () => {
    const r = allocatePower(reqs, 30, 'PRIORITY');
    expect(r.get('c')).toBe(22);
    expect(r.get('a')).toBe(7);
    expect(r.get('b')).toBe(0); // queda 1 kW < 1,4 kW → en pausa
  });
  it('reparto equitativo con redistribución del sobrante', () => {
    const r = allocatePower(reqs, 30, 'EQUAL');
    expect(r.get('a')).toBeCloseTo(7);
    expect(r.get('b')).toBeCloseTo(7);
    expect(r.get('c')).toBeCloseTo(16);
  });
  it('sin potencia disponible, todos en pausa', () => {
    const r = allocatePower(reqs, 0, 'EQUAL');
    expect([...r.values()].every((v) => v === 0)).toBe(true);
  });
});

describe('requestKw', () => {
  it('pide la potencia plena hasta el 80 % de batería', () => {
    expect(requestKw(7, 50)).toBe(7);
    expect(requestKw(7, null)).toBe(7);
  });
  it('reduce la potencia arriba del 80 % con un piso del 35 %', () => {
    expect(requestKw(7, 90)).toBeCloseTo(3.5);
    expect(requestKw(7, 99)).toBeCloseTo(7 * 0.35);
  });
});
