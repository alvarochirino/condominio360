import { NotificationsController } from './notifications.controller';
import { pushMessage } from './notifications.service';

describe('Push: mensaje a Expo', () => {
  it('lleva canal según la pantalla, prioridad alta y el condominio en data', () => {
    const m = pushMessage('ExponentPushToken[x]', {
      condominiumId: 'c1',
      title: 'Nueva expensa',
      body: 'Vence el 10',
      data: { screen: 'payments', chargeId: 'ch1' },
    });
    expect(m).toMatchObject({ to: 'ExponentPushToken[x]', channelId: 'pagos', priority: 'high', sound: 'default' });
    expect(m.data).toEqual({ screen: 'payments', chargeId: 'ch1', condominiumId: 'c1' });
  });
  it('portería para paquetes y seguridad; default sin pantalla', () => {
    expect(pushMessage('t', { title: 'a', body: 'b', data: { screen: 'parcels' } }).channelId).toBe('porteria');
    expect(pushMessage('t', { title: 'a', body: 'b', data: { screen: 'security' } }).channelId).toBe('porteria');
    expect(pushMessage('t', { title: 'a', body: 'b' })).toMatchObject({ channelId: 'default', data: { condominiumId: null } });
  });
});

describe('DELETE /notifications/devices/:token', () => {
  const prisma = { deviceToken: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) } };
  const ctrl = new NotificationsController(prisma as never, {} as never, {} as never);
  it('sólo borra el token si es del usuario autenticado y no revela si existía', async () => {
    await expect(ctrl.unregister({ id: 'u1' } as never, 'ExponentPushToken[abc]')).resolves.toBeUndefined();
    expect(prisma.deviceToken.deleteMany).toHaveBeenCalledWith({ where: { token: 'ExponentPushToken[abc]', userId: 'u1' } });
  });
});
