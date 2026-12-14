import { localHour } from './smartcharge.service';

describe('localHour (hora de Bolivia, UTC-4)', () => {
  it('convierte UTC a hora local de La Paz', () => {
    expect(localHour(new Date('2026-12-14T14:00:00Z'))).toBe(10);
    expect(localHour(new Date('2026-12-14T03:30:00Z'))).toBe(23);
    expect(localHour(new Date('2026-12-14T04:00:00Z'))).toBe(0);
  });
});
