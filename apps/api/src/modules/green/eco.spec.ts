import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { canEdit, challengeProgress, checkLogDate, ECO_DEFAULT_ACTIONS, EV_ACTION_KEY, impact, weekStart, weekStreak } from './eco';
import { ChallengeDto, EcoLogDto } from './eco.controller';

const errs = async <T extends object>(cls: new () => T, b: object) => (await validate(plainToInstance(cls, b))).map((e) => e.property).sort();

describe('EcoResidente: cálculos (fase 12)', () => {
  it('el catálogo cubre las 5 categorías, con claves únicas y la movilidad eléctrica', () => {
    expect(new Set(ECO_DEFAULT_ACTIONS.map((a) => a.category))).toEqual(new Set(['RESIDUOS', 'ENERGIA', 'EQUIPOS', 'AGUA', 'MOVILIDAD']));
    expect(new Set(ECO_DEFAULT_ACTIONS.map((a) => a.key)).size).toBe(ECO_DEFAULT_ACTIONS.length);
    expect(ECO_DEFAULT_ACTIONS.some((a) => a.key === EV_ACTION_KEY && a.unit === 'km')).toBe(true);
    expect(ECO_DEFAULT_ACTIONS.filter((a) => a.requiresProof).every((a) => a.category === 'EQUIPOS')).toBe(true);
  });

  it('impacto = cantidad × factor (redondeado)', () => {
    expect(impact({ co2eKgPerUnit: 0.9, waterLPerUnit: 0, energyWhPerUnit: 0, pointsPerUnit: 2 }, 12.5)).toEqual({ co2eKg: 11.25, waterL: 0, energyWh: 0, points: 25 });
    expect(impact({ co2eKgPerUnit: 0.0003, waterLPerUnit: 1, energyWhPerUnit: 0, pointsPerUnit: 0.02 }, 200)).toEqual({ co2eKg: 0.06, waterL: 200, energyWh: 0, points: 4 });
  });

  it('fechas: ni futuras ni de hace más de 31 días', () => {
    expect(checkLogDate('2026-12-17', '2026-12-17')).toBeNull();
    expect(checkLogDate('2026-11-16', '2026-12-17')).toBeNull();
    expect(checkLogDate('2026-11-15', '2026-12-17')).toMatch(/31 días/);
    expect(checkLogDate('2026-12-18', '2026-12-17')).toMatch(/futuro/);
    expect(checkLogDate('2026-13-01', '2026-12-17')).toMatch(/inválida/);
  });

  it('se edita dentro de las 48 h', () => {
    const now = Date.UTC(2026, 11, 17, 12);
    expect(canEdit(new Date(now - 47 * 3_600_000), now)).toBe(true);
    expect(canEdit(new Date(now - 49 * 3_600_000), now)).toBe(false);
  });

  it('racha semanal: semanas seguidas con acciones (lunes a domingo)', () => {
    expect(weekStart('2026-12-17')).toBe('2026-12-14'); // jueves → lunes
    expect(weekStart('2026-12-14')).toBe('2026-12-14');
    expect(weekStreak(['2026-12-15', '2026-12-09', '2026-12-01'], '2026-12-17')).toBe(3);
    expect(weekStreak(['2026-12-09', '2026-12-01'], '2026-12-17')).toBe(2); // esta semana todavía no, no corta
    expect(weekStreak(['2026-11-20'], '2026-12-17')).toBe(0);
    expect(weekStreak([], '2026-12-17')).toBe(0);
  });

  it('retos: por acción suma cantidades; por categoría cuenta acciones; sólo dentro de sus fechas', () => {
    const logs = [
      { actionId: 'rec', category: 'RESIDUOS', quantity: 120, date: '2026-12-05' },
      { actionId: 'rec', category: 'RESIDUOS', quantity: 100, date: '2026-12-20' },
      { actionId: 'comp', category: 'RESIDUOS', quantity: 3, date: '2026-12-06' },
      { actionId: 'rec', category: 'RESIDUOS', quantity: 50, date: '2026-11-30' },
    ];
    expect(challengeProgress({ target: 200, startDate: '2026-12-01', endDate: '2026-12-31', actionId: 'rec', category: null }, logs)).toEqual({ done: 220, pct: 100 });
    expect(challengeProgress({ target: 10, startDate: '2026-12-01', endDate: '2026-12-31', actionId: null, category: 'RESIDUOS' }, logs)).toEqual({ done: 3, pct: 30 });
  });

  it('DTO del registro y del reto', async () => {
    expect(await errs(EcoLogDto, { actionId: 'a', quantity: 2, date: '2026-12-17' })).toEqual([]);
    expect(await errs(EcoLogDto, { actionId: 'a', quantity: 0, date: '17/12' })).toEqual(['date', 'quantity']);
    expect(await errs(ChallengeDto, { title: 'Reciclá 200 kg', actionId: 'x', target: 200, startDate: '2026-12-01', endDate: '2026-12-31' })).toEqual([]);
    expect(await errs(ChallengeDto, { title: 'X', target: 0, startDate: 'hoy', endDate: '2026-12-31' })).toEqual(['startDate', 'target', 'title']);
  });
});
