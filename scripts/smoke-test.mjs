#!/usr/bin/env node
/**
 * Prueba de humo de extremo a extremo contra un entorno levantado con datos de demostración
 * (API + gateway OCPP + simulador de cargador TOBOROCHI-CP01).
 *
 *   API_URL=http://localhost:3000/api/v1 node scripts/smoke-test.mjs
 *
 * Recorre: login por rol, multi-tenencia, módulos, finanzas (expensa → pago → confirmación),
 * reservas, accesos QR, paquetería, mantenimiento, publicaciones y una carga completa SMART CHARGE.
 */
const API = process.env.API_URL ?? 'http://localhost:3000/api/v1';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo2026!';
let failures = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, cond, extra) {
  if (cond) console.log(`  ✔ ${name}`);
  else {
    failures++;
    console.log(`  ✘ ${name}`, extra ?? '');
  }
}

async function call(token, method, path, body, condo) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(condo ? { 'X-Condominium-Id': condo } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : undefined;
  } catch {
    data = text;
  }
  return { status: res.status, data };
}

async function login(email) {
  const r = await call(null, 'POST', '/auth/login', { email, password: PASSWORD });
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

async function main() {
  console.log(`API: ${API}\n`);

  console.log('Autenticación y multi-tenencia');
  const admin = await login('admin@toborochi.bo');
  const toborochi = admin.user.memberships.find((m) => m.condominiumName === 'Condominio Toborochi');
  const other = admin.user.memberships.find((m) => m.condominiumName !== 'Condominio Toborochi');
  check('admin ve 2 condominios', admin.user.memberships.length === 2);
  const A = (m, p, b) => call(admin.accessToken, m, p, b, toborochi.condominiumId);
  check('sin X-Condominium-Id con 2 condominios → 403', (await call(admin.accessToken, 'GET', '/units')).status === 403);
  const otherUnits = await call(admin.accessToken, 'GET', '/units', null, other.condominiumId);
  check('segundo condominio aislado (66 unidades)', otherUnits.data.length === 66, otherUnits.data.length);
  check('SMART CHARGE bloqueado donde no está activo', (await call(admin.accessToken, 'GET', '/smartcharge/chargers', null, other.condominiumId)).status === 403);
  check('login inválido → 401', (await call(null, 'POST', '/auth/login', { email: 'admin@toborochi.bo', password: 'xxxxxxx' })).status === 401);

  const res = await login('residente@toborochi.bo');
  const R = (m, p, b) => call(res.accessToken, m, p, b);
  const unitId = res.user.memberships[0].units[0].id;
  check('residente tiene la unidad C-07', res.user.memberships[0].units[0].code === 'C-07');
  check('residente no puede listar todas las unidades', (await R('GET', '/units')).status === 403);
  const refreshed = await call(null, 'POST', '/auth/refresh', { refreshToken: res.refreshToken });
  check('refresh token rota', refreshed.status === 200 && refreshed.data.refreshToken !== res.refreshToken);
  check('refresh token usado no se reutiliza', (await call(null, 'POST', '/auth/refresh', { refreshToken: res.refreshToken })).status === 401);

  console.log('\nFinanzas');
  const st0 = (await R('GET', `/finance/statement/${unitId}`)).data;
  check('estado de cuenta con saldo pendiente', st0.balanceCents > 0, st0.balanceCents);
  const pay = await R('POST', '/finance/payments', { unitId, amountCents: st0.balanceCents, method: 'TRANSFER', reference: 'SMOKE-001' });
  check('residente informa pago (PENDING)', pay.status === 201 && pay.data.status === 'PENDING', pay.data);
  check('residente no puede confirmar su pago', (await R('POST', `/finance/payments/${pay.data.id}/confirm`)).status === 403);
  const contador = await login('contador@toborochi.bo');
  const conf = await call(contador.accessToken, 'POST', `/finance/payments/${pay.data.id}/confirm`);
  check('contador confirma el pago', conf.status === 200 && conf.data.status === 'CONFIRMED', conf.data);
  const st1 = (await R('GET', `/finance/statement/${unitId}`)).data;
  check('saldo queda en cero y cargos pagados', st1.balanceCents === 0 && st1.charges.every((c) => c.status === 'PAID'), st1.balanceCents);
  const period = new Date(Date.now() + 62 * 86_400_000).toISOString().slice(0, 7);
  const emit = await A('POST', '/finance/charges/emit-monthly', { period });
  check('emisión mensual a 24 unidades', emit.data.created === 24, emit.data);
  const emit2 = await A('POST', '/finance/charges/emit-monthly', { period });
  check('emisión es idempotente', emit2.data.created === 0 && emit2.data.skipped === 24, emit2.data);

  console.log('\nReservas');
  const areas = (await R('GET', '/common-areas')).data;
  const padel = areas.find((a) => a.name.includes('pádel'));
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const r1 = await R('POST', '/reservations', { commonAreaId: padel.id, startsAt: `${day}T10:00:00-04:00`, endsAt: `${day}T11:00:00-04:00` });
  check('reserva directa aprobada', r1.status === 201 && r1.data.status === 'APPROVED', r1.data);
  const r2 = await R('POST', '/reservations', { commonAreaId: padel.id, startsAt: `${day}T10:30:00-04:00`, endsAt: `${day}T11:30:00-04:00` });
  check('reserva superpuesta rechazada (409)', r2.status === 409);
  const r3 = await R('POST', '/reservations', { commonAreaId: padel.id, startsAt: `${day}T05:00:00-04:00`, endsAt: `${day}T06:00:00-04:00` });
  check('fuera de horario rechazada (400)', r3.status === 400);

  console.log('\nAccesos y portería');
  const now = Date.now();
  const pass = await R('POST', '/access/passes', { visitorName: 'Visita Smoke', vehiclePlate: '1234abc', validFrom: new Date(now - 60_000).toISOString(), validUntil: new Date(now + 3_600_000).toISOString(), maxUses: 1 });
  check('pase QR generado', pass.status === 201 && pass.data.code.startsWith('C360-'), pass.data);
  const guard = await login('guardia@toborochi.bo');
  const G = (m, p, b) => call(guard.accessToken, m, p, b);
  const v1 = await G('POST', '/access/validate', { code: pass.data.code, direction: 'IN' });
  check('guardia valida ingreso', v1.data.valid === true, v1.data);
  const v2 = await G('POST', '/access/validate', { code: pass.data.code, direction: 'IN' });
  check('segundo ingreso con pase de 1 uso rechazado', v2.data.valid === false, v2.data);
  check('residente no puede validar pases', (await R('POST', '/access/validate', { code: pass.data.code })).status === 403);
  const parcel = await G('POST', '/parcels', { unitId, description: 'Caja smoke', carrier: 'DHL' });
  check('guardia registra paquete', parcel.status === 201);
  const myParcels = (await R('GET', '/parcels?mine=true')).data;
  check('residente ve su paquete', myParcels.some((p) => p.id === parcel.data.id));

  console.log('\nMantenimiento y publicaciones');
  const tk = await R('POST', '/maintenance/tickets', { title: 'Luz del pasillo', description: 'Foco quemado', priority: 'LOW' });
  check('residente crea ticket', tk.status === 201);
  const ann = await A('POST', '/announcements', { type: 'EVENTO', title: 'Prueba smoke', body: 'Texto', ctaLabel: 'Confirmo', ctaAction: 'interest' });
  check('administración publica en el carrusel', ann.status === 201);
  const feed = (await R('GET', '/announcements')).data;
  check('residente ve la publicación', feed.some((a) => a.id === ann.data.id));
  check('residente confirma interés', (await R('POST', `/announcements/${ann.data.id}/interest`)).status === 200);
  await A('DELETE', `/announcements/${ann.data.id}`);

  console.log('\nSMART CHARGE');
  const chargers = (await R('GET', '/smartcharge/chargers')).data;
  const cp = chargers.find((c) => c.chargePointId === 'TOBOROCHI-CP01');
  check('cargador conectado por OCPP', cp && cp.status !== 'OFFLINE', cp?.status);
  const conn = cp.connectors.find((k) => k.status === 'AVAILABLE');
  check('conector disponible', !!conn, cp.connectors.map((k) => k.status));
  const est = await R('POST', '/smartcharge/estimate', { connectorId: conn.id, vehicleKind: 'AUTO', currentSoc: 30, targetSoc: 80 });
  check('estimación de carga', est.status === 200 && est.data.energyWh > 0, est.data);
  const packs = (await R('GET', '/smartcharge/packs')).data;
  const moto = packs.find((p) => p.name === 'Pack Moto');
  const w = await R('POST', `/smartcharge/packs/${moto.id}/buy`, {});
  check('compra de pack acredita 20 kWh', w.status === 201 && w.data.balanceWh >= 20_000, w.data);
  const start = await R('POST', '/smartcharge/sessions/start', { connectorId: conn.id, targetSoc: 80, billing: 'WALLET', vehicleKind: 'AUTO' });
  check('inicio remoto aceptado por el cargador', start.status === 201 && start.data.status === 'PENDING', start.data);
  const dup = await R('POST', '/smartcharge/sessions/start', { connectorId: conn.id, targetSoc: 80, billing: 'WALLET' });
  check('segunda carga simultánea rechazada', dup.status === 409, dup.status);

  let s;
  for (let i = 0; i < 20; i++) {
    await sleep(1500);
    s = (await R('GET', `/smartcharge/sessions/${start.data.id}`)).data;
    if (s.status === 'ACTIVE' && s.energyWh > 0) break;
  }
  check('sesión activa con lecturas de energía', s.status === 'ACTIVE' && s.energyWh > 0, s);
  const stop = await R('POST', `/smartcharge/sessions/${start.data.id}/stop`);
  check('detención remota solicitada', stop.status === 200);
  for (let i = 0; i < 20; i++) {
    await sleep(1000);
    s = (await R('GET', `/smartcharge/sessions/${start.data.id}`)).data;
    if (s.status === 'COMPLETED') break;
  }
  check('sesión completada y valorizada', s.status === 'COMPLETED' && s.costCents > 0, s);
  const w2 = (await R('GET', '/smartcharge/wallet')).data;
  check('consumo descontado de la bolsa', w2.transactions.some((t) => t.type === 'CONSUMPTION'), w2.transactions.slice(0, 3));
  const resv = await R('POST', '/smartcharge/reservations', { connectorId: conn.id, startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), durationMinutes: 60, targetSoc: 80, vehicleKind: 'AUTO' });
  check('reserva de cargador', resv.status === 201, resv.data);
  check('cancelación de reserva', (await R('POST', `/smartcharge/reservations/${resv.data.id}/cancel`)).data.status === 'CANCELLED');

  const dash = (await A('GET', '/dashboard/summary')).data;
  check('tablero con indicadores SMART CHARGE', dash.smartCharge && dash.smartCharge.monthEnergyWh > 0, dash.smartCharge);

  console.log('\nControl Room');
  check('tablero informa cargadores en falla', typeof dash.smartCharge?.chargersFaulted === 'number', dash.smartCharge);
  const live = (await A('GET', '/energy/live')).data;
  check('energía en vivo (FV/BESS simulados, EV real)', live.source === 'simulado' && live.hasSolar && live.hasBess && live.hist.length > 0, live && { source: live.source, hasSolar: live.hasSolar, n: live.hist?.length });
  check('curva con muestras cada 15 min hasta ahora', live.hist.every((p, i) => i === 0 || Math.abs(p.h - live.hist[i - 1].h - 0.25) < 1e-9));
  const news = (await A('GET', '/dashboard/feed')).data;
  check('novedades del día incluyen la carga EV', Array.isArray(news) && news.some((f) => f.type === 'ev' && f.msg.includes('inicia carga')), news?.slice?.(0, 5));
  check('residente no accede a energía del condominio', (await R('GET', '/energy/live')).status === 403);
  const sa = await login('superadmin@condominio360.bo');
  check('perfil corporativo ve todos los condominios', sa.user.memberships.length >= 2, sa.user.memberships.map((m) => m.condominiumName));
  const saOther = sa.user.memberships.find((m) => m.condominiumName !== 'Condominio Toborochi');
  check('superadministrador opera en otro condominio', (await call(sa.accessToken, 'GET', '/dashboard/summary', null, saOther.condominiumId)).status === 200);

  console.log(failures ? `\n${failures} verificación(es) fallaron` : '\nTodas las verificaciones pasaron');
  process.exit(failures ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
