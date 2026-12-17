import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PUSH_CHANNELS, pushChannel, pushRoute } from './push';

test('canal de Android según la pantalla del aviso', () => {
  assert.equal(pushChannel('payments'), 'pagos');
  assert.equal(pushChannel('finance'), 'pagos');
  assert.equal(pushChannel('parcels'), 'porteria');
  assert.equal(pushChannel('security'), 'porteria');
  assert.equal(pushChannel('services'), 'mantenimiento');
  assert.equal(pushChannel('charge'), 'carga');
  assert.equal(pushChannel('velatacuses'), 'comunidad');
  assert.equal(pushChannel('changos'), 'comunidad');
  assert.equal(pushRoute('changos', 'resident'), '/(resident)/velatacuses');
  assert.equal(pushRoute('mascotas', 'resident'), '/(resident)/mascotas');
  assert.equal(pushRoute('eco', 'resident'), '/(resident)/verde?tab=eco');
  assert.equal(pushChannel('otra'), 'default');
  assert.equal(pushChannel(undefined), 'default');
});

test('todos los canales usados existen', () => {
  const ids = new Set<string>(PUSH_CHANNELS.map((c) => c.id));
  for (const s of ['payments', 'visits', 'reservations', 'maintenance', 'charge', 'agenda', 'x']) assert.ok(ids.has(pushChannel(s)));
});

test('residente: cada aviso abre su pantalla', () => {
  assert.equal(pushRoute('payments', 'resident'), '/(resident)/payments');
  assert.equal(pushRoute('parcels', 'resident'), '/(resident)/parcels');
  assert.equal(pushRoute('security', 'resident'), '/(resident)/notifications');
  assert.equal(pushRoute('announcements', 'resident'), '/(resident)');
});

test('guardia: portería, seguridad y paquetes', () => {
  assert.equal(pushRoute('visits', 'guard'), '/(guard)/visits');
  assert.equal(pushRoute('security', 'guard'), '/(guard)/visits');
  assert.equal(pushRoute('parcels', 'guard'), '/(guard)/parcels');
  assert.equal(pushRoute('payments', 'guard'), null);
});

test('sin ruta: finanzas, pantallas desconocidas o sin perfil', () => {
  assert.equal(pushRoute('finance', 'resident'), null);
  assert.equal(pushRoute('otra', 'resident'), null);
  assert.equal(pushRoute(undefined, 'resident'), null);
  assert.equal(pushRoute('payments', null), null);
});
