import { auditToFeed, mergeFeed, notificationsToFeed, sessionsToFeed, type FeedLookups } from './feed';

const lookups: FeedLookups = {
  paymentUnit: new Map([['p1', 'C-07']]),
  passInfo: new Map([['q1', { visitor: 'Rosa Cuéllar', unit: 'C-12' }]]),
  parcelUnit: new Map([['k1', 'C-03']]),
  chargerName: new Map([['ch1', 'EV-04']]),
};
const at = new Date('2026-12-14T14:00:00Z');
const dayStart = new Date('2026-12-14T04:00:00Z');

describe('Novedades del día', () => {
  it('redacta pagos, QR y paquetes con la unidad', () => {
    expect(auditToFeed({ createdAt: at, action: 'PAYMENT_CONFIRMED', entityId: 'p1', data: { amountCents: 150000 } }, lookups)).toEqual({
      at: at.toISOString(),
      type: 'pay',
      msg: 'Pago confirmado de Bs 1.500,00 · C-07',
    });
    expect(auditToFeed({ createdAt: at, action: 'PASS_CREATED', entityId: 'q1', data: null }, lookups)?.msg).toBe('QR emitido para Rosa Cuéllar → C-12');
    expect(auditToFeed({ createdAt: at, action: 'PARCEL_RECEIVED', entityId: 'k1', data: null }, lookups)?.type).toBe('acc');
  });

  it('omite acciones que no son novedades operativas', () => {
    expect(auditToFeed({ createdAt: at, action: 'ANNOUNCEMENT_UPDATED', entityId: 'x', data: null }, lookups)).toBeNull();
  });

  it('agrupa la misma notificación enviada a varias personas y marca fallas', () => {
    const n = { createdAt: at, title: 'Falla en cargador', body: 'EV-04: GroundFailure' };
    const out = notificationsToFeed([n, { ...n }, { ...n }]);
    expect(out).toEqual([{ at: at.toISOString(), type: 'fail', msg: 'EV-04: GroundFailure' }]);
  });

  it('informa inicio y fin de cargas del día como el prototipo', () => {
    const out = sessionsToFeed(
      [
        { startedAt: at, endedAt: new Date(at.getTime() + 3_600_000), status: 'COMPLETED', energyWh: 23300, costCents: 4194, stopReason: 'EVDisconnected', vehicleKind: 'AUTO', charger: 'EV-05', unit: 'C-07' },
        { startedAt: null, endedAt: at, status: 'CANCELLED', energyWh: 0, costCents: 0, stopReason: null, vehicleKind: 'AUTO', charger: 'EV-01', unit: null },
      ],
      dayStart,
    );
    expect(out.map((x) => x.msg)).toEqual(['EV-05: inicia carga auto · C-07', 'EV-05: carga completa · 23,3 kWh → Bs 41,94 a C-07']);
  });

  it('ordena de más reciente a más antigua', () => {
    const a = { at: '2026-12-14T10:00:00.000Z', type: 'ev' as const, msg: 'a' };
    const b = { at: '2026-12-14T12:00:00.000Z', type: 'pay' as const, msg: 'b' };
    expect(mergeFeed([a], [b]).map((x) => x.msg)).toEqual(['b', 'a']);
  });
});

describe('Expensas en novedades', () => {
  it('usa el período legible y omite emisiones vacías', () => {
    const l = { paymentUnit: new Map(), passInfo: new Map(), parcelUnit: new Map(), chargerName: new Map() };
    const at = new Date('2026-12-05T12:00:00Z');
    expect(auditToFeed({ createdAt: at, action: 'EXPENSAS_EMITTED', entityId: 'c', data: { period: '2026-12', created: 24 } }, l)?.msg).toBe('Expensas dic. 2026 emitidas a 24 unidades');
    expect(auditToFeed({ createdAt: at, action: 'EXPENSAS_EMITTED', entityId: 'c', data: { period: '2026-12', created: 0 } }, l)).toBeNull();
  });
});
