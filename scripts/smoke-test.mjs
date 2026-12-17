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
import { readFileSync } from 'node:fs';
import { createHmac } from 'node:crypto';

const API = process.env.API_URL ?? 'http://localhost:3000/api/v1';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo2026!';
function localEnvValue(name) {
  try {
    const line = readFileSync(new URL('../apps/api/.env', import.meta.url), 'utf8')
      .split(/\r?\n/)
      .find((row) => row.startsWith(`${name}=`));
    return line?.slice(name.length + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
  } catch {
    return undefined;
  }
}
const INTERNAL_API_KEY = process.env.INTERNAL_API_KEY ?? localEnvValue('INTERNAL_API_KEY') ?? 'dev-internal-key';
let failures = 0;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function check(name, cond, extra) {
  if (cond) console.log(`  ✔ ${name}`);
  else {
    failures++;
    console.log(`  ✘ ${name}`, extra ?? '');
  }
}

/** Sube una imagen PNG de 1 px con el token dado (fotos de paquetes, árboles…). */
const PNG_1PX = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
async function uploadPng(token, condo, name = 'foto.png') {
  const form = new FormData();
  form.append('file', new Blob([PNG_1PX], { type: 'image/png' }), name);
  const res = await fetch(API + '/files', { method: 'POST', headers: { authorization: `Bearer ${token}`, ...(condo ? { 'x-condominium-id': condo } : {}) }, body: form });
  return res.json();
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

async function internal(method, path, body) {
  const res = await fetch(API + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Internal-Key': INTERNAL_API_KEY,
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

async function login(email, password = PASSWORD) {
  let r = await call(null, 'POST', '/auth/login', { email, password });
  // El login tiene límite de 10 intentos por minuto: si se alcanza, se espera la ventana (no se relaja la seguridad).
  if (r.status === 429) {
    await new Promise((ok) => setTimeout(ok, 61_000));
    r = await call(null, 'POST', '/auth/login', { email, password });
  }
  if (r.status !== 200) throw new Error(`login ${email}: ${r.status} ${JSON.stringify(r.data)}`);
  return r.data;
}

async function main() {
  console.log(`API: ${API}\n`);

  console.log('Autenticación y multi-tenencia');
  const admin = await login('admin@toborochi.bo');
  const toborochi = admin.user.memberships.find((m) => m.condominiumName === 'Condominio Toborochi');
  const other = admin.user.memberships.find((m) => m.condominiumName === 'Urbanización Motacú');
  check('admin ve 2 condominios', admin.user.memberships.length === 2);
  const A = (m, p, b) => call(admin.accessToken, m, p, b, toborochi.condominiumId);
  check('sin X-Condominium-Id con 2 condominios → 403', (await call(admin.accessToken, 'GET', '/units')).status === 403);
  const otherUnits = await call(admin.accessToken, 'GET', '/units', null, other.condominiumId);
  check('segundo condominio aislado (30 lotes de Motacú)', otherUnits.data.length === 30 && otherUnits.data.every((u) => u.code.startsWith('L-')), otherUnits.data.length);
  check('SMART CHARGE bloqueado donde no está activo', (await call(admin.accessToken, 'GET', '/smartcharge/chargers', null, other.condominiumId)).status === 403);
  check('login inválido → 401', (await call(null, 'POST', '/auth/login', { email: 'admin@toborochi.bo', password: 'xxxxxxx' })).status === 401);

  const res = await login('residente@toborochi.bo');
  const R = (m, p, b) => call(res.accessToken, m, p, b);
  const unitId = res.user.memberships[0].units[0].id;
  check('residente tiene la unidad C-07', res.user.memberships[0].units[0].code === 'C-07');
  check('residente no puede listar todas las unidades', (await R('GET', '/units')).status === 403);
  check('residente no puede consultar el inventario de activos', (await R('GET', '/maintenance/assets')).status === 403);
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
  // Fase 5: pasarela de pago (proveedor simulado) desde la app.
  const co = await R('POST', '/finance/payments/checkout', { unitId, amountCents: 1000, method: 'QR', concept: 'Pago de expensas' });
  check('checkout QR crea pago pendiente con QR', co.status === 201 && co.data.payment.status === 'PENDING' && !!co.data.qrPayload && !!co.data.expiresAt, co.data);
  const rec = await call(contador.accessToken, 'POST', '/finance/payments/reconcile', { ids: [co.data.payment.id] });
  check('checkout en curso no se concilia a mano', rec.status === 200 && rec.data.reconciled === 0, rec.data);
  const chk = await R('POST', `/finance/payments/${co.data.payment.id}/check`);
  check('consulta a la pasarela confirma el pago', chk.status === 200 && chk.data.status === 'CONFIRMED', chk.data);
  const tr = await R('POST', '/finance/payments/checkout', { unitId, amountCents: 1000, method: 'TRANSFER', concept: 'Pago de expensas' });
  check('transferencia con referencia de la unidad y datos bancarios', tr.status === 201 && tr.data.payment.reference.startsWith('C-07-') && !!tr.data.bank, tr.data);
  const sum0 = (await A('GET', '/finance/summary')).data;
  check('resumen del período activo (último emitido)', /^\d{4}-\d{2}$/.test(sum0.period) && sum0.units === 36 && sum0.emittedCents > 0, sum0 && { period: sum0.period, units: sum0.units });
  const period = sum0.nextPeriod;
  const emit = await A('POST', '/finance/charges/emit-monthly', { period, budgetCents: sum0.budgetCents });
  check('emisión mensual a 36 unidades', emit.data.created === 36, emit.data);
  const emit2 = await A('POST', '/finance/charges/emit-monthly', { period });
  check('emisión es idempotente', emit2.data.created === 0 && emit2.data.skipped === 36, emit2.data);
  const sum1 = (await A('GET', '/finance/summary')).data;
  check('al emitir, el período activo pasa al siguiente', sum1.period === period && sum1.byConcept.expensa > 0, sum1.period);

  console.log('\nReservas');
  const areas = (await R('GET', '/common-areas')).data;
  const cancha = areas.find((a) => a.name === 'Cancha polifuncional');
  const day = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const r1 = await R('POST', '/reservations', { commonAreaId: cancha.id, startsAt: `${day}T17:00:00-04:00`, endsAt: `${day}T19:00:00-04:00` });
  check('reserva directa aprobada', r1.status === 201 && r1.data.status === 'APPROVED', r1.data);
  const r2 = await R('POST', '/reservations', { commonAreaId: cancha.id, startsAt: `${day}T17:00:00-04:00`, endsAt: `${day}T19:00:00-04:00` });
  check('turno sin cupo rechazado (409)', r2.status === 409, r2.data);
  const r3 = await R('POST', '/reservations', { commonAreaId: cancha.id, startsAt: `${day}T05:00:00-04:00`, endsAt: `${day}T06:00:00-04:00` });
  check('fuera de los turnos rechazada (400)', r3.status === 400);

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
  check('guardia sin foto del paquete → 400', (await G('POST', '/parcels', { unitId, description: 'Caja smoke', carrier: 'DHL' })).status === 400);
  const gPhoto = await uploadPng(guard.accessToken, null, 'paquete.png');
  const parcel = await G('POST', '/parcels', { unitId, description: 'Caja smoke', carrier: 'DHL', photoFileId: gPhoto.id });
  check('guardia registra paquete con foto', parcel.status === 201 && !!parcel.data.photoUrl, parcel.data);
  const myParcels = (await R('GET', '/parcels?mine=true')).data;
  check('residente ve su paquete', myParcels.some((p) => p.id === parcel.data.id));

  await fase2(A, R, unitId);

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
  const veh = await R('GET', '/smartcharge/vehicles');
  check('vehículos de la unidad', veh.status === 200 && veh.data.some((v) => v.plate === '3487KTR') && veh.data.some((v) => v.kind === 'MOTO'), veh.data);
  const start = await R('POST', '/smartcharge/sessions/start', { connectorId: conn.id, targetSoc: 80, billing: 'WALLET', vehicleKind: 'AUTO', startSoc: 30, vehicleLabel: 'BYD Dolphin', batteryKwh: 45 });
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
  const upd = await R('PATCH', `/smartcharge/sessions/${start.data.id}`, { targetSoc: 100, notify80: false });
  check('ajustes de la carga (100 % y sin aviso al 80 %)', upd.status === 200 && upd.data.targetSoc === 100 && upd.data.notify80 === false, upd.data);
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
  const resv = await R('POST', '/smartcharge/reservations', { connectorId: conn.id, startsAt: new Date(Date.now() + 2 * 86_400_000).toISOString(), durationMinutes: 60, targetSoc: 80, vehicleKind: 'AUTO', billing: 'QR_AL_TERMINAR', startSoc: 30, batteryKwh: 45 });
  check('reserva de cargador', resv.status === 201, resv.data);
  check('reserva guarda cobro y estimación', resv.data.billing === 'QR_AL_TERMINAR' && resv.data.estimatedWh > 0 && resv.data.estimatedMinutes > 0, resv.data);
  const resvDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date(resv.data.startsAt));
  const bk = await R('GET', `/smartcharge/connectors/${conn.id}/booked?date=${resvDay}`);
  check('horarios ocupados del conector', bk.status === 200 && bk.data.some((x) => x.startsAt === resv.data.startsAt), bk.data);
  check('cancelación de reserva', (await R('POST', `/smartcharge/reservations/${resv.data.id}/cancel`)).data.status === 'CANCELLED');

  console.log('\nPolíticas EV y mantenimiento');
  const policy = await A('GET', '/smartcharge/policy');
  check('política EV devuelve todos sus límites', policy.status === 200 && policy.data.maxSessionMinutes > 0 && policy.data.reservationGraceMinutes >= 0 && policy.data.maxActiveSessionsPerUnit >= 1, policy.data);
  const initialAssets = await A('GET', '/maintenance/assets');
  const serviceAsset = initialAssets.data.find((asset) => !asset.chargerId);
  check('inventario incluye ubicación y próxima fecha de mantenimiento', !!serviceAsset && !!serviceAsset.location && !!serviceAsset.nextDueAt, initialAssets.data?.length);
  const order = await A('POST', '/maintenance/tickets', {
    assetId: serviceAsset?.id,
    title: 'Servicio preventivo smoke',
    description: 'Verificación automatizada de mantenimiento',
    kind: 'PREVENTIVE',
    priority: 'LOW',
  });
  check('administración crea OT preventiva asociada al activo', order.status === 201 && order.data.assetId === serviceAsset?.id && order.data.number >= 1001, order.data);
  if (order.status === 201) {
    const startedOrder = await A('PATCH', `/maintenance/tickets/${order.data.id}`, { status: 'IN_PROGRESS' });
    check('OT avanza a en curso', startedOrder.status === 200 && startedOrder.data.status === 'IN_PROGRESS', startedOrder.data);
    const closedOrder = await A('PATCH', `/maintenance/tickets/${order.data.id}`, { status: 'CLOSED' });
    check('cerrar OT registra su fecha de cierre', closedOrder.status === 200 && !!closedOrder.data.closedAt, closedOrder.data);
    const servicedAsset = (await A('GET', '/maintenance/assets')).data.find((asset) => asset.id === serviceAsset?.id);
    check('activo queda operativo con mantenimiento actualizado', servicedAsset?.status === 'OPERATIONAL' && !!servicedAsset.lastServiceAt, servicedAsset);
  }

  const faultEvent = await internal('POST', '/internal/ocpp/status', {
    chargePointId: cp.chargePointId,
    connectorId: conn.connectorNumber,
    status: 'Faulted',
    errorCode: 'GroundFailure',
    info: 'Falla automatizada de smoke test',
  });
  check('gateway OCPP reporta una falla', faultEvent.status === 200, faultEvent.data);
  const chargerAsset = (await A('GET', '/maintenance/assets')).data.find((asset) => asset.chargerId === cp.id);
  const faultOrder = (await A('GET', '/maintenance/tickets')).data.find((ticket) => ticket.source === 'CHARGER_FAULT' && ticket.chargerId === cp.id && ['OPEN', 'IN_PROGRESS'].includes(ticket.status));
  check('falla OCPP abre OT correctiva ligada al activo del cargador', !!faultOrder && faultOrder.assetId === chargerAsset?.id && chargerAsset?.status === 'MAINTENANCE', { faultOrder, chargerAsset });
  if (faultOrder) {
    const repairedOrder = await A('PATCH', `/maintenance/tickets/${faultOrder.id}`, { status: 'CLOSED' });
    const repairedAsset = (await A('GET', '/maintenance/assets')).data.find((asset) => asset.chargerId === cp.id);
    check('cerrar la OT devuelve el activo del cargador a operación', repairedOrder.status === 200 && repairedAsset?.status === 'OPERATIONAL', { order: repairedOrder.data, asset: repairedAsset });
  }

  check('residente no puede cambiar las políticas EV', (await R('PUT', '/smartcharge/policy', { maxActiveSessionsPerUnit: 5 })).status === 403);
  const pol2 = await A('PUT', '/smartcharge/policy', { maxSessionMinutes: 240, idleFeeCentsPerHour: 500, allocation: 'EQUAL' });
  check('administración actualiza las políticas EV', pol2.status === 200 && pol2.data.maxSessionMinutes === 240 && pol2.data.allocation === 'EQUAL', pol2.data);
  await A('PUT', '/smartcharge/policy', { maxSessionMinutes: policy.data.maxSessionMinutes, idleFeeCentsPerHour: policy.data.idleFeeCentsPerHour, allocation: policy.data.allocation });
  const ev02 = (await A('GET', '/smartcharge/chargers')).data.find((c) => c.name === 'EV-02');
  const ev02Asset = (await A('GET', '/maintenance/assets')).data.find((a) => a.chargerId === ev02?.id);
  const manualFault = await A('POST', `/smartcharge/chargers/${ev02?.id}/fault`, { message: 'Falla reportada por el operador' });
  const manualOrder = (await A('GET', '/maintenance/tickets')).data.find((t) => t.chargerId === ev02?.id && t.status === 'OPEN');
  check('Reportar falla deja el cargador fuera de servicio con OT sobre su activo', manualFault.status === 200 && manualFault.data.status === 'FAULTED' && manualOrder?.assetId === ev02Asset?.id && manualOrder?.number > 1003, { charger: manualFault.data?.status, manualOrder });
  const fixed = await A('POST', `/smartcharge/chargers/${ev02?.id}/repair`);
  const fixedOrder = (await A('GET', '/maintenance/tickets')).data.find((t) => t.id === manualOrder?.id);
  check('Marcar reparado cierra la OT del cargador', fixed.status === 200 && fixed.data.status !== 'FAULTED' && fixedOrder?.status === 'CLOSED', { charger: fixed.data?.status, order: fixedOrder?.status });

  const dash = (await A('GET', '/dashboard/summary')).data;
  check('tablero con indicadores SMART CHARGE', dash.smartCharge && dash.smartCharge.monthEnergyWh > 0, dash.smartCharge);

  console.log('\nControl Room');
  check('tablero informa cargadores en falla', typeof dash.smartCharge?.chargersFaulted === 'number', dash.smartCharge);
  const live = (await A('GET', '/energy/live')).data;
  check('energía en vivo (FV/BESS simulados, EV real)', live.source === 'simulado' && live.hasSolar && live.hasBess && live.hist.length > 0, live && { source: live.source, hasSolar: live.hasSolar, n: live.hist?.length });
  check('curva con lecturas cada 5 min hasta ahora', live.hist.every((p, i) => i === 0 || (p.h > live.hist[i - 1].h && p.h - live.hist[i - 1].h <= 5 / 60 + 1e-6)), live.hist.slice(-3));
  const news = (await A('GET', '/dashboard/feed')).data;
  check('novedades del día incluyen la carga EV', Array.isArray(news) && news.some((f) => f.type === 'ev' && f.msg.includes('inicia carga')), news?.slice?.(0, 5));
  check('residente no accede a energía del condominio', (await R('GET', '/energy/live')).status === 403);
  const sa = await login('superadmin@condominio360.bo');
  check('perfil corporativo ve todos los condominios', sa.user.memberships.length >= 2, sa.user.memberships.map((m) => m.condominiumName));
  const saOther = sa.user.memberships.find((m) => m.condominiumName !== 'Condominio Toborochi');
  check('superadministrador opera en otro condominio', (await call(sa.accessToken, 'GET', '/dashboard/summary', null, saOther.condominiumId)).status === 200);

  await fase4(A, R, admin, sa, toborochi.condominiumId, other.condominiumId, unitId);
  await fase9(A, R, toborochi.condominiumId, other.condominiumId, unitId, res.accessToken);
  await fase12(A, R, res.accessToken, toborochi.condominiumId);
  await fase13(A, R, admin.accessToken, res.accessToken, toborochi.condominiumId);
  await fase14(A, R, res.accessToken, toborochi.condominiumId, other.condominiumId);

  console.log(failures ? `\n${failures} verificación(es) fallaron` : '\nTodas las verificaciones pasaron');
  process.exit(failures ? 1 : 0);
}

/** Fase 14 (extensiones): Mascotas, dominio del dueño portado de KuraVet. */
async function fase14(A, R, resToken, tobId, motacuId) {
  console.log('\nMascotas');
  const V = (m, p, b) => call(vecTok, m, p, b, tobId);
  const G = (m, p, b) => call(gTok, m, p, b, tobId);
  const vecTok = (await login('vecino@toborochi.bo')).accessToken;
  const gTok = (await login('guardia@toborochi.bo')).accessToken;
  const h = (await R('GET', '/pets/home')).data;
  const toby = h.pets?.find((p) => p.name === 'Toby');
  check('mascotas de la casa de demostración', h.pets?.length === 2 && !!toby, h.pets?.map?.((p) => p.name));
  check('vacunas vencidas o por vencer en el inicio', h.vaccinesDue === 2, h.vaccinesDue);
  check('veterinarias 24 h primero y normas', h.vets?.[0]?.is24h === true && h.rules?.length === 4, h.vets);
  check('6 servicios y 20 consejos de ejemplo', (await R('GET', '/pets/services')).data.length === 6 && (await A('GET', '/pets/admin/tips')).data.length === 20);
  const card = (await R('GET', `/pets/${toby.id}/card`)).data;
  check('carnet con estado de vacunas', card.vaccinations.some((v) => v.vaccine === 'Antirrábica' && v.status === 'por_vencer') && card.vaccinations.some((v) => v.status === 'al_dia'), card.vaccinations?.map?.((v) => [v.vaccine, v.status]));
  // Aislamiento: otra unidad no ve la ficha; portería ve sólo lo básico.
  check('otra unidad no ve la ficha → 404', (await V('GET', `/pets/${toby.id}/card`)).status === 404);
  check('otra unidad no ve mascotas ajenas', !(await V('GET', '/pets')).data.some((p) => p.id === toby.id));
  check('otra unidad no reserva pa’ mascota ajena → 404', (await V('POST', '/pets/bookings', { petId: toby.id, itemId: card.pet.id, date: '2099-01-01', billing: 'EXPENSAS' })).status === 404);
  const gb = await G('GET', `/pets/basic?unitId=${toby.unitId}`);
  check('portería ve nombre, especie, color y foto', gb.status === 200 && gb.data.length === 2 && gb.data[0].name && !('allergies' in gb.data[0]) && !('microchip' in gb.data[0]), gb.data);
  check('portería no ve la ficha de salud → 404', (await G('GET', `/pets/${toby.id}/card`)).status === 404);
  check('residente no usa la vista de portería → 403', (await R('GET', `/pets/basic?unitId=${toby.unitId}`)).status === 403);
  check('sin membresía en otro condominio → 403', (await call(resToken, 'GET', '/pets/home', null, motacuId)).status === 403);
  // Alta con foto privada.
  const ph = await uploadPng(resToken, tobId, 'luna.png');
  const luna = await R('POST', '/pets', { name: 'Luna', species: 'CONEJO', color: 'Blanca', birthDate: '2025-10-01', photoFileId: ph.id });
  check('alta de mascota con foto', luna.status === 201 && !!luna.data.photoUrl && luna.data.photoUrl.includes('sig='), luna.data);
  check('la foto queda privada', (await fetch(API + '/files/' + ph.id)).status === 404);
  check('microchip repetido → 409', (await R('POST', '/pets', { name: 'Otra', species: 'OTRO', microchip: '123456789' })).status === 201 && (await R('POST', '/pets', { name: 'Otra2', species: 'OTRO', microchip: '123456789' })).status === 409);
  check('vacuna con fecha futura → 400', (await R('POST', `/pets/${luna.data.id}/vaccinations`, { vaccine: 'Mixomatosis', appliedAt: '2099-01-01' })).status === 400);
  const vac = await R('POST', `/pets/${luna.data.id}/vaccinations`, { vaccine: 'Mixomatosis', appliedAt: '2026-01-10', nextAt: '2026-01-20' });
  check('vacuna vencida', vac.status === 201 && vac.data.status === 'vencida', vac.data);
  // Tratamiento: las dosis las genera la API; se marcan desde 2 h antes.
  const lp = new Date(Date.now() - 4 * 3_600_000);
  const today = lp.toISOString().slice(0, 10);
  const hh = String(lp.getUTCHours()).padStart(2, '0');
  const tr = await R('POST', `/pets/${luna.data.id}/treatments`, { name: 'Antibiótico', dose: '0,5 ml', everyHours: 8, days: 3, startDate: today, startTime: `${hh}:00` });
  check('tratamiento con 9 dosis generadas', tr.status === 201 && tr.data.total === 9, tr.data && tr.data.total);
  check('primera dosis se marca', (await R('POST', `/pets/doses/${tr.data.doses[0].id}`)).status === 200);
  check('la misma dosis dos veces → 409', (await R('POST', `/pets/doses/${tr.data.doses[0].id}`)).status === 409);
  check('dosis de mañana todavía no → 400', (await R('POST', `/pets/doses/${tr.data.doses[5].id}`)).status === 400);
  check('demasiadas dosis → 400', (await R('POST', `/pets/${luna.data.id}/treatments`, { name: 'X', dose: '1', everyHours: 4, days: 90, startDate: today, startTime: '08:00' })).status === 400);
  // Reservas: el precio lo calcula la API.
  const items = (await R('GET', '/pets/services')).data;
  const hotel = items.find((i) => i.kind === 'HOSPEDAJE');
  const paseo = items.find((i) => i.kind === 'PASEO');
  const d1 = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
  const d4 = new Date(Date.now() + 6 * 86_400_000).toISOString().slice(0, 10);
  const hb = await R('POST', '/pets/bookings', { petId: toby.id, itemId: hotel.id, date: d1, endDate: d4, billing: 'EXPENSAS', priceCents: 1 });
  check('hospedaje: 3 noches × precio (calculado en la API)', hb.status === 400 || (hb.status === 201 && hb.data.priceCents === hotel.priceCents * 3), hb.data);
  const hb2 = hb.status === 201 ? hb : await R('POST', '/pets/bookings', { petId: toby.id, itemId: hotel.id, date: d1, endDate: d4, billing: 'EXPENSAS' });
  check('hospedaje reservado', hb2.status === 201 && hb2.data.priceCents === hotel.priceCents * 3 && hb2.data.nights === 3 && hb2.data.status === 'SOLICITADA', hb2.data);
  check('hospedaje de más de 60 noches → 400', (await R('POST', '/pets/bookings', { petId: toby.id, itemId: hotel.id, date: d1, endDate: '2099-01-01', billing: 'EXPENSAS' })).status === 400);
  check('residente no confirma → 403', (await R('PATCH', `/pets/bookings/${hb2.data.id}`, { status: 'CONFIRMADA' })).status === 403);
  check('saltar de SOLICITADA a FINALIZADA → 409', (await A('PATCH', `/pets/bookings/${hb2.data.id}`, { status: 'FINALIZADA' })).status === 409);
  for (const s of ['CONFIRMADA', 'EN_CURSO']) await A('PATCH', `/pets/bookings/${hb2.data.id}`, { status: s, assignedTo: 'Hotelito' });
  check('en curso ya no se cancela → 409', (await R('POST', `/pets/bookings/${hb2.data.id}/cancel`)).status === 409);
  const before = (await R('GET', '/finance/charges')).data.length;
  const fin = await A('PATCH', `/pets/bookings/${hb2.data.id}`, { status: 'FINALIZADA', report: 'Comió bien y jugó en el patio.' });
  const after = (await R('GET', '/finance/charges')).data;
  check('al finalizar va a la cuenta de la unidad', fin.status === 200 && !!fin.data.chargeId && after.length === before + 1 && after.some((c) => c.amountCents === hotel.priceCents * 3 && c.type === 'SERVICIO'), { st: fin.status, before, after: after.length });
  check('califica el servicio terminado', (await R('POST', `/pets/bookings/${hb2.data.id}/rate`, { rating: 5 })).data.rating === 5);
  // Pagar ahora: el cargo se crea al reservar y se anula si cancela antes de pagar.
  const pb = await R('POST', '/pets/bookings', { petId: toby.id, itemId: paseo.id, date: d1, time: '09:00', billing: 'PAGO_AHORA' });
  check('pago ahora crea el cargo y queda solicitada', pb.status === 201 && !!pb.data.chargeId && pb.data.paid === false && pb.data.status === 'SOLICITADA', pb.data);
  const cn = await R('POST', `/pets/bookings/${pb.data.id}/cancel`);
  const voided = (await R('GET', '/finance/charges')).data.every((c) => c.id !== pb.data.chargeId || c.status === 'VOID');
  check('cancelar antes de pagar anula el cargo', cn.status === 200 && cn.data.status === 'CANCELADA' && voided);
  // Consejos y administración.
  const tips = (await R('GET', '/pets/tips')).data;
  check('consejos según especie y edad', tips.length > 0 && tips.every((t) => t.forPets.length > 0) && tips.some((t) => t.species === 'CONEJO'), tips.length);
  check('marcar consejo como útil', (await R('POST', `/pets/tips/${tips[0].id}/read`, { helpful: true })).status === 200 && (await R('GET', '/pets/tips')).data.find((t) => t.id === tips[0].id).helpful === true);
  const adm = (await A('GET', '/pets/admin?overdue=true')).data;
  check('administración ve vacunas vencidas por unidad', adm.some((p) => p.name === 'Mishi') && adm.every((p) => p.vaccinesOverdue > 0), adm.map((p) => p.name));
  const vet = await A('POST', '/pets/admin/vets', { name: 'Vet de prueba', phone: '+59170000000', is24h: false });
  check('administración carga una veterinaria', vet.status === 201 && (await A('DELETE', `/pets/admin/vets/${vet.data.id}`)).status === 204);
  check('residente no edita servicios → 403', (await R('POST', '/pets/admin/services', { kind: 'PASEO', name: 'Nope', provider: 'Nope', priceCents: 1, period: 'UNICO' })).status === 403);
  check('baja de mascota', (await R('PATCH', `/pets/${luna.data.id}`, { active: false })).data.active === false);
}

/** Fase 13 (extensiones): Guardianes del monte y La tele del velatacú. */
async function fase13(A, R, adminToken, resToken, tobId) {
  console.log('\nGuardianes del monte y La tele del velatacú');
  const h = (await R('GET', '/kids')).data;
  const st = h.principles?.[0];
  check('7 estaciones de principios', h.principles?.length === 7 && st.situaciones.length === 3, h.principles?.length);
  check('la opción correcta no viaja a la app', !JSON.stringify(h.principles).includes('correcta') && !JSON.stringify(h.principles).includes('explica'));
  check('canal con videos curados por edad', h.channel?.length >= 2 && h.channel.every((v) => ['youtube', 'vimeo', 'archivo'].includes(v.provider) && v.audience), h.channel);
  const w = await R('POST', `/kids/principios/${st.id}/answer`, { situacion: 0, option: 0 });
  check('respuesta incorrecta explica y no suma', w.status === 200 && w.data.correct === false && w.data.added === 0 && w.data.answer === 1 && !!w.data.explica, w.data);
  const r0 = await R('POST', `/kids/principios/${st.id}/answer`, { situacion: 0, option: 1 });
  check('acierto suma 10', r0.data.correct && r0.data.added === 10 && !r0.data.completed, r0.data);
  check('la misma situación no repite puntos', (await R('POST', `/kids/principios/${st.id}/answer`, { situacion: 0, option: 1 })).data.added === 0);
  await R('POST', `/kids/principios/${st.id}/answer`, { situacion: 1, option: 0 });
  const r2 = await R('POST', `/kids/principios/${st.id}/answer`, { situacion: 2, option: 1 });
  check('estación completa suma el bono', r2.data.completed === true && r2.data.added === 30, r2.data);
  check('el avance queda guardado', (await R('GET', '/kids')).data.principles[0].done.length === 3);
  check('situación inexistente → 400', (await R('POST', `/kids/principios/${st.id}/answer`, { situacion: 4, option: 0 })).status === 400);
  check('sin velatacú registrado no juega → 403', (await A('POST', `/kids/principios/${st.id}/answer`, { situacion: 0, option: 1 })).status === 403);
  // Canal: la API extrae y valida el id del video.
  const yt = await A('POST', '/kids/content', { kind: 'CANAL', audience: 'changuito', title: 'Video de prueba', data: { url: 'https://youtu.be/abcDEF12_-x', duracionSeg: 90 } });
  check('canal: enlace de YouTube normalizado', yt.status === 201 && yt.data.data.provider === 'youtube' && yt.data.data.videoId === 'abcDEF12_-x' && !yt.data.data.url, yt.data);
  check('canal: listas de reproducción → 400', (await A('POST', '/kids/content', { kind: 'CANAL', audience: 'changuito', title: 'Lista', data: { url: 'https://www.youtube.com/playlist?list=PL1', duracionSeg: 90 } })).status === 400);
  check('canal: otros sitios → 400', (await A('POST', '/kids/content', { kind: 'CANAL', audience: 'joven', title: 'Otro', data: { url: 'https://example.com/v.mp4', duracionSeg: 90 } })).status === 400);
  check('residente no publica en el canal → 403', (await R('POST', '/kids/content', { kind: 'CANAL', audience: 'joven', title: 'Mío', data: { url: 'https://vimeo.com/76979871', duracionSeg: 60 } })).status === 403);
  check('estación con 2 situaciones → 400', (await A('POST', '/kids/content', { kind: 'PRINCIPIO', title: 'Corta', data: { icon: 'leaf', color: '#18764a', intro: 'Hola', situaciones: [] } })).status === 400);
  // MP4 propio: sólo administración; se sirve por partes.
  const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 0x18]), Buffer.from('ftypmp42'), Buffer.alloc(200, 1)]);
  const up = async (token) => {
    const form = new FormData();
    form.append('file', new Blob([mp4], { type: 'video/mp4' }), 'clip.mp4');
    const r = await fetch(API + '/files', { method: 'POST', headers: { authorization: `Bearer ${token}`, 'x-condominium-id': tobId }, body: form });
    return { status: r.status, data: await r.json() };
  };
  check('residente no sube videos → 400', (await up(resToken)).status === 400);
  const fv = await up(adminToken);
  check('administración sube un MP4', fv.status === 201 && !!fv.data.id, fv.data);
  const own = await A('POST', '/kids/content', { kind: 'CANAL', audience: 'joven', title: 'Nuestro video', data: { fileId: fv.data.id, duracionSeg: 30 } });
  check('canal con MP4 propio', own.status === 201 && own.data.data.provider === 'archivo', own.data);
  const ch = (await R('GET', '/kids')).data.channel.find((v) => v.id === own.data.id);
  const part = await fetch(ch.fileUrl, { headers: { range: 'bytes=0-9' } });
  check('el video se sirve por partes (206)', part.status === 206 && part.headers.get('content-range') === `bytes 0-9/${mp4.length}` && (await part.arrayBuffer()).byteLength === 10, part.status);
  for (const c of [yt.data, own.data]) await A('PATCH', `/kids/content/${c.id}`, { active: false });
}

/** Fase 12 (extensiones): EcoResidente, registro de acciones, validación con foto, retos y ranking. */
async function fase12(A, R, resToken, tobId) {
  console.log('\nEcoResidente');
  const acts = (await R('GET', '/green/eco/actions')).data;
  const bici = acts.find((a) => a.key === 'bici');
  const inv = acts.find((a) => a.key === 'aire_inverter');
  check('catálogo de acciones de ejemplo', acts.length >= 18 && bici && inv?.requiresProof, acts.length);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date());
  const l = await R('POST', '/green/eco/logs', { actionId: bici.id, quantity: 10, date: today, note: 'al trabajo' });
  check('registro manual validado con CO₂e y puntos', l.status === 201 && l.data.status === 'VALIDADO' && Math.abs(l.data.co2eKg - 1.7) < 0.01 && l.data.points === 5, l.data);
  check('tope diario de la acción → 400', (await R('POST', '/green/eco/logs', { actionId: bici.id, quantity: 55, date: today })).status === 400);
  check('fecha futura → 400', (await R('POST', '/green/eco/logs', { actionId: bici.id, quantity: 1, date: '2099-01-01' })).status === 400);
  check('acción con respaldo sin foto → 400', (await R('POST', '/green/eco/logs', { actionId: inv.id, quantity: 1, date: today })).status === 400);
  const ph = await uploadPng(resToken, tobId, 'aire.png');
  const p = await R('POST', '/green/eco/logs', { actionId: inv.id, quantity: 1, date: today, photoFileId: ph.id });
  check('con foto queda por validar', p.status === 201 && p.data.status === 'PENDIENTE' && p.data.points === 50 && !!p.data.photoUrl, p.data);
  const pend = (await A('GET', '/green/eco/logs?all=true&status=PENDIENTE')).data;
  check('administración ve las pendientes', pend.some((x) => x.id === p.data.id));
  check('residente no valida → 403', (await R('POST', `/green/eco/logs/${p.data.id}/review`, { status: 'VALIDADO' })).status === 403);
  const v = await A('POST', `/green/eco/logs/${p.data.id}/review`, { status: 'VALIDADO' });
  check('validada suma puntos', v.status === 200 && v.data.status === 'VALIDADO' && v.data.points === 50, v.data);
  const e = await R('PATCH', `/green/eco/logs/${l.data.id}`, { quantity: 8 });
  check('corrige su registro en 48 h', e.status === 200 && e.data.points === 4, e.data);
  check('borra su registro', (await R('DELETE', `/green/eco/logs/${l.data.id}`)).status === 204);
  const mine = (await R('GET', '/green/eco/logs')).data;
  check('historial sólo de su unidad e incluye SMART CHARGE', mine.every((x) => x.unitCode === mine[0].unitCode) && mine.some((x) => x.source === 'SMART_CHARGE'), mine.map((x) => [x.unitCode, x.source]));
  await R('PUT', '/green/eco/ranking', { optIn: false });
  let s = (await R('GET', '/green/eco/summary')).data;
  check('resumen: impacto propio y retos', s.mine.points > 0 && s.mine.co2eKg > 0 && s.challenges.length >= 1 && s.rankingOptIn === false, s.mine);
  check('ranking sin su unidad si no se sumó', !s.ranking.some((r) => r.mine));
  await R('PUT', '/green/eco/ranking', { optIn: true });
  s = (await R('GET', '/green/eco/summary')).data;
  check('ranking voluntario con su unidad', s.ranking.some((r) => r.mine));
  const g = (await R('GET', '/green')).data;
  check('Verde suma el aporte de EcoResidente aparte', g.ecoKgYear > 0 && g.ecoParticipants >= 1, { kg: g.ecoKgYear, n: g.ecoParticipants });
  const ch = await A('POST', '/green/eco/challenges', { title: 'Reto de prueba del smoke', target: 10, category: 'MOVILIDAD', startDate: today, endDate: today });
  check('administración publica un reto', ch.status === 201 && ch.data.active, ch.data);
  check('residente no crea retos → 403', (await R('POST', '/green/eco/challenges', { title: 'Nope nope', target: 1, category: 'AGUA', startDate: today, endDate: today })).status === 403);
  const up = await A('PATCH', `/green/eco/actions/${bici.id}`, { co2eKgPerUnit: 0.2 });
  check('factor configurable', up.status === 200 && up.data.co2eKgPerUnit === 0.2, up.data);
  await A('PATCH', `/green/eco/actions/${bici.id}`, { co2eKgPerUnit: 0.17 });
}

/** Fase 9 (extensiones): paquetería con lista y foto privada; contactos de emergencia. */
async function fase9(A, R, tobId, motacuId, residentUnitId, resToken) {
  console.log('\nFase 9 · Paquetería con foto y contactos de emergencia');
  const gTok = (await login('guardia@toborochi.bo')).accessToken;
  const G = (m, p, b) => call(gTok, m, p, b, tobId);
  const opts = (await G('GET', '/parcels/options')).data;
  const caja = opts.find((o) => o.label === 'Caja mediana');
  const dhl = opts.find((o) => o.kind === 'EMPRESA' && o.label === 'DHL');
  const otro = opts.find((o) => o.kind === 'DESCRIPCION' && o.freeText);
  check('lista de paquetería del condominio', !!caja && !!dhl && !!otro && opts.some((o) => o.label === 'Correos de Bolivia'), opts?.length);
  const optsM = (await A('GET', '/parcels/options')).data;
  const motOpts = (await call((await login('admin@toborochi.bo')).accessToken, 'GET', '/parcels/options', null, motacuId)).data;
  check('cada condominio tiene su propia lista', motOpts.length > 0 && !motOpts.some((o) => optsM.some((x) => x.id === o.id)));

  const photo = await uploadPng(gTok, tobId, 'paquete.png');
  const p = await G('POST', '/parcels', { unitId: residentUnitId, optionId: caja.id, carrierOptionId: dhl.id, photoFileId: photo.id });
  check('paquete elegido de la lista y con foto', p.status === 201 && p.data.description === 'Caja mediana' && p.data.carrier === 'DHL' && /sig=/.test(p.data.photoUrl ?? ''), p.data);
  const mine = (await R('GET', '/parcels?mine=true')).data.find((x) => x.id === p.data.id);
  check('el residente ve la foto con URL firmada', !!mine?.photoUrl && (await fetch(mine.photoUrl)).status === 200, mine);
  check('la foto sin firma no se descarga', (await fetch(`${API}/files/${photo.id}`)).status === 404);
  check('la foto con firma alterada no se descarga', (await fetch(mine.photoUrl.replace(/sig=[^&]+/, 'sig=xxxx'))).status === 404);
  const note = (await R('GET', '/notifications')).data.find((n) => n.data?.parcelId === p.data.id);
  check('el aviso lleva empresa, código y foto', !!note && note.body.includes('DHL') && note.body.includes(p.data.pickupCode) && /sig=/.test(note.data.photoUrl ?? ''), note);
  check('la misma foto no sirve pa’ otro paquete', (await G('POST', '/parcels', { unitId: residentUnitId, optionId: caja.id, photoFileId: photo.id })).status === 400);
  const resPhoto = await uploadPng(resToken, tobId, 'ajena.png');
  check('foto subida por otro usuario → 403', (await G('POST', '/parcels', { unitId: residentUnitId, optionId: caja.id, photoFileId: resPhoto.id })).status === 403);
  check('opción de otro condominio → 400', (await G('POST', '/parcels', { unitId: residentUnitId, optionId: motOpts[0].id, photoFileId: (await uploadPng(gTok, tobId)).id })).status === 400);
  check('«Otro» sin detalle → 400', (await G('POST', '/parcels', { unitId: residentUnitId, optionId: otro.id, photoFileId: (await uploadPng(gTok, tobId)).id })).status === 400);
  const po = await G('POST', '/parcels', { unitId: residentUnitId, optionId: otro.id, description: 'Planta en maceta', photoFileId: (await uploadPng(gTok, tobId)).id });
  check('«Otro» con detalle escrito', po.status === 201 && po.data.description === 'Planta en maceta', po.data);

  // Residente de otra unidad: no ve el paquete ni su foto.
  const zu = await A('POST', '/units', { code: `Y-${String(Date.now()).slice(-4)}`, coefficient: 0.001 });
  const zMail = `vecino${Date.now()}@toborochi.bo`;
  await A('POST', `/units/${zu.data.id}/residents`, { email: zMail, fullName: 'Vecino de prueba', type: 'OWNER', password: 'Prueba2026!' });
  const Z = (m, path, b) => call(zTok, m, path, b, tobId);
  const zTok = (await login(zMail, 'Prueba2026!')).accessToken;
  const zList = (await Z('GET', '/parcels')).data;
  check('residente de otra unidad no ve el paquete ni su foto', Array.isArray(zList) && !zList.some((x) => x.id === p.data.id), zList?.length);

  // Administración: lista y foto obligatoria.
  const no = await A('POST', '/parcels/options', { kind: 'EMPRESA', label: 'Mercado Libre' });
  check('administración agrega una empresa', no.status === 201 && (await G('GET', '/parcels/options')).data.some((o) => o.id === no.data.id), no.data);
  check('residente no edita la lista → 403', (await R('POST', '/parcels/options', { kind: 'EMPRESA', label: 'X empresa' })).status === 403);
  await A('PATCH', `/parcels/options/${no.data.id}`, { active: false });
  check('opción pausada no aparece en portería', !(await G('GET', '/parcels/options')).data.some((o) => o.id === no.data.id) && (await A('GET', '/parcels/options?all=true')).data.some((o) => o.id === no.data.id));
  await A('PATCH', '/condominiums/current/settings', { parcelPhotoRequired: false });
  check('foto opcional: guardia registra sin foto', (await G('POST', '/parcels', { unitId: residentUnitId, optionId: caja.id })).status === 201);
  const back = await A('PATCH', '/condominiums/current/settings', { parcelPhotoRequired: true });
  check('foto obligatoria otra vez', back.data.settings.parcelPhotoRequired === true && (await G('POST', '/parcels', { unitId: residentUnitId, optionId: caja.id })).status === 400);

  // Contactos de emergencia.
  const cs = (await R('GET', '/condominiums/current/contacts')).data;
  check('contactos de emergencia en la app', ['BOMBEROS', 'POLICIA', 'AMBULANCIA'].every((k) => cs.some((c) => c.kind === k)) && cs.find((c) => c.kind === 'BOMBEROS').phone === '119', cs);
  const nc = await A('POST', '/condominiums/current/contacts', { kind: 'OTRO', label: 'Guardia municipal', phone: '+591 3 3330000' });
  check('administración agrega un contacto', nc.status === 201, nc.data);
  check('teléfono inválido → 400', (await A('POST', '/condominiums/current/contacts', { kind: 'OTRO', label: 'Malo', phone: 'llamame' })).status === 400);
  check('residente no agrega contactos → 403', (await R('POST', '/condominiums/current/contacts', { kind: 'OTRO', label: 'Yo', phone: '123' })).status === 403);
  await A('PATCH', `/condominiums/current/contacts/${nc.data.id}`, { active: false });
  check('contacto pausado no aparece en la app', !(await R('GET', '/condominiums/current/contacts')).data.some((c) => c.id === nc.data.id));
  check('quitar contacto', (await A('DELETE', `/condominiums/current/contacts/${nc.data.id}`)).status === 204);
}

/** Fase 2: copropietarios, expensas y pagos, áreas comunes y accesos (W2–W5 del prototipo admin). */
async function fase2(A, R, residentUnitId) {
  console.log('\nCopropietarios y unidades');
  const units = (await A('GET', '/units')).data;
  const code = (c) => units.find((u) => u.code === c);
  check('36 casas del prototipo con superficie y coeficiente', units.length === 36 && units.every((u) => u.areaM2 > 0 && u.coefficient > 0), units.length);
  const coefSum = units.reduce((s, u) => s + u.coefficient, 0);
  check('coeficientes por superficie suman 1', Math.abs(coefSum - 1) < 0.001, coefSum);
  check('cada unidad tiene propietario', units.every((u) => u.residents.some((r) => r.type === 'OWNER')));
  check('hay unidades con inquilino', units.some((u) => u.residents.some((r) => r.type === 'TENANT')));
  check('mora informada por unidad', units.every((u) => typeof u.inMora === 'boolean'));
  check('residente no ve el resumen financiero', (await R('GET', '/finance/summary')).status === 403);

  console.log('\nExpensas y pagos');
  const before = (await A('GET', '/finance/summary')).data;
  check('residente no puede emitir cuotas extraordinarias', (await R('POST', '/finance/charges/extraordinary', { concept: 'Prueba', totalCents: 100 })).status === 403);
  const ex = await A('POST', '/finance/charges/extraordinary', { concept: 'Impermeabilización de cubierta del salón', totalCents: 1_800_000 });
  check('cuota extraordinaria prorrateada a 36 unidades', ex.status === 201 && ex.data.created === 36, ex.data);
  const after = (await A('GET', '/finance/summary')).data;
  check('el prorrateo suma exactamente el total', after.byConcept.extra - before.byConcept.extra === 1_800_000, after.byConcept);
  check('emitido del período incluye la cuota', after.emittedCents - before.emittedCents === 1_800_000);
  const c07 = code('C-07');
  const st = (await A('GET', `/finance/statement/${c07.id}`)).data;
  const share = st.charges.find((c) => c.type === 'EXTRAORDINARIA');
  check('cuota de C-07 según su coeficiente', share && Math.abs(share.amountCents - 1_800_000 * c07.coefficient) <= 2, share?.amountCents);
  check('últimos movimientos (14) con la cuota', after.movements.length === 14 && after.movements.some((m) => m.description.startsWith('Cuota extraordinaria')));
  const c12 = code('C-12');
  const pay = await A('POST', '/finance/payments', { unitId: c12.id, amountCents: 10_000, method: 'EWALLET' });
  check('administración registra pago con billetera (por conciliar)', pay.status === 201 && pay.data.status === 'PENDING', pay.data);
  const pend = (await A('GET', '/finance/payments?status=PENDING')).data;
  const rec = await A('POST', '/finance/payments/reconcile', { ids: pend.map((p) => p.id) });
  check('conciliación de pagos pendientes', rec.status === 200 && rec.data.reconciled === pend.length && pend.length > 0, rec.data);
  check('sin pagos por conciliar', (await A('GET', '/finance/summary')).data.pendingPayments === 0);

  console.log('\nÁreas comunes (reglamento y reservas de administración)');
  const areas = (await A('GET', '/common-areas')).data.filter((a) => a.active);
  check('5 áreas con turnos y reglamento', areas.length === 5 && areas.every((a) => a.slots.length > 0 && a.rules), areas.map((a) => a.name));
  const churr = areas.find((a) => a.name === 'Churrasquera');
  const pool = areas.find((a) => a.name === 'Piscina');
  check('garantía y cupo por área', churr.depositCents === 20_000 && churr.maxPerSlot === 1 && pool.maxPerSlot === 6);
  const d5 = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
  const slot = (d, s) => ({ startsAt: `${d}T${s.slice(0, 5)}:00-04:00`, endsAt: `${d}T${s.slice(6)}:00-04:00` });
  const ra = await A('POST', '/reservations', { commonAreaId: churr.id, unitId: c12.id, ...slot(d5, '18:00–23:00') });
  check('administración reserva a nombre de C-12', ra.status === 201 && ra.data.status === 'APPROVED' && ra.data.unitCode === 'C-12', ra.data);
  const st12 = (await A('GET', `/finance/statement/${c12.id}`)).data;
  check('tarifa cargada al estado de cuenta de la unidad', st12.charges.some((c) => c.type === 'RESERVA' && c.amountCents === 15_000 && c.status !== 'VOID'));
  const rb = await A('POST', '/reservations', { commonAreaId: churr.id, unitId: c07.id, ...slot(d5, '18:00–23:00') });
  check('churrasquera sin cupo en ese turno (409)', rb.status === 409 && String(rb.data.message).includes('sin cupo'), rb.data);
  const p1 = await A('POST', '/reservations', { commonAreaId: pool.id, unitId: c07.id, ...slot(d5, '08:00–12:00') });
  const p2 = await A('POST', '/reservations', { commonAreaId: pool.id, unitId: c12.id, ...slot(d5, '08:00–12:00') });
  check('piscina admite varias reservas por turno', p1.status === 201 && p2.status === 201);
  const cx = await A('POST', `/reservations/${ra.data.id}/cancel`);
  check('cancelación anticipada sin penalización', cx.status === 201 && cx.data.penaltyCents === 0, cx.data);
  const st12b = (await A('GET', `/finance/statement/${c12.id}`)).data;
  check('cargo de la reserva anulado', !st12b.charges.some((c) => c.period === `RES-${ra.data.id}`));
  const cancha = areas.find((a) => a.name === 'Cancha polifuncional');
  const now = Date.now();
  const lateSlots = [];
  for (const off of [0, 1]) {
    const d = new Date(now - 4 * 3_600_000 + off * 86_400_000).toISOString().slice(0, 10);
    for (const s of cancha.slots) {
      const t = new Date(`${d}T${s.slice(0, 5)}:00-04:00`).getTime();
      if (t > now + 600_000 && t < now + 86_400_000) lateSlots.push(slot(d, s));
    }
  }
  let rl;
  for (const s of lateSlots) {
    rl = await A('POST', '/reservations', { commonAreaId: cancha.id, unitId: c12.id, ...s });
    if (rl.status === 201) break;
  }
  const cl = await A('POST', `/reservations/${rl.data.id}/cancel`);
  check('cancelación con menos de 24 h: penalización del 50 %', cl.data.penaltyCents === 2_000, { rl: rl.data, cl: cl.data });

  console.log('\nAccesos, visitas y paquetería');
  const visits0 = (await A('GET', '/access/visits')).data;
  check('registro de visitas con personas dentro', visits0.filter((v) => v.state === 'dentro').length >= 2, visits0.map((v) => [v.visitorName, v.state]));
  const t0 = Date.now();
  const qr = await A('POST', '/access/passes', { unitId: c07.id, kind: 'DELIVERY', visitorName: 'Delivery Smoke', validFrom: new Date(t0).toISOString(), validUntil: new Date(t0 + 2 * 3_600_000).toISOString() });
  check('administración genera QR temporal (Delivery)', qr.status === 201 && qr.data.kind === 'DELIVERY' && qr.data.unitCode === 'C-07', qr.data);
  const state = async () => (await A('GET', '/access/visits')).data.find((v) => v.id === qr.data.id)?.state;
  check('visita autorizada', (await state()) === 'autorizada');
  check('registrar ingreso', (await A('POST', '/access/validate', { code: qr.data.code, direction: 'IN' })).data.valid && (await state()) === 'dentro');
  check('registrar salida', (await A('POST', '/access/validate', { code: qr.data.code, direction: 'OUT' })).data.valid && (await state()) === 'salio');
  check('salida sin ingreso rechazada', (await A('POST', '/access/validate', { code: qr.data.code, direction: 'OUT' })).data.valid === false);
  const pk = await A('POST', '/parcels', { unitId: residentUnitId, description: 'Caja pequeña · Courier' });
  const dl = await A('POST', `/parcels/${pk.data.id}/deliver`, {});
  check('paquete registrado y entregado desde la administración', pk.status === 201 && dl.status === 201 && dl.data.status === 'DELIVERED', dl.data);
}

/** Fase 4: EMS (W7), Indicadores (W9) y Plataforma (W10). */
async function fase4(A, R, admin, sa, tobId, motacuId, residentUnitId) {
  console.log('\nEnergía · EMS');
  const SA = (m, p, b, c = tobId) => call(sa.accessToken, m, p, b, c);
  const rules = await A('GET', '/energy/rules');
  check('reglas del EMS', rules.status === 200 && ['solar', 'tarifa', 'respaldo'].includes(rules.data.mode), rules.data);
  const upd = await A('PUT', '/energy/rules', { mode: 'tarifa', reservePct: 40, gridKw: 90, gridCentsPerKwh: 85, evFromBess: true, exportSurplus: true });
  check('aplicar reglas del EMS', upd.status === 200 && upd.data.mode === 'tarifa' && upd.data.reservePct === 40 && upd.data.exportSurplus === true, upd.data);
  const live2 = (await A('GET', '/energy/live')).data;
  check('el sitio refleja las reglas', live2.site.gridKw === 90 && live2.mode === 'tarifa' && live2.site.pvKwp === 60, live2.site);
  check('reglas inválidas → 400', (await A('PUT', '/energy/rules', { reservePct: 2 })).status === 400);
  check('residente no cambia reglas', (await R('PUT', '/energy/rules', { mode: 'solar' })).status === 403);
  await A('PUT', '/energy/rules', rules.data);
  const assets = (await A('GET', '/energy/assets')).data;
  check('integración de equipos (5, simulador)', assets.length === 5 && assets.every((a) => a.status === 'SIMULATOR') && assets[3].protocol === 'OCPP 1.6J sobre WebSocket', assets);
  check('lecturas cada 5 min guardadas', live2.hist.length >= 2, live2.hist.length);
  const tot = (await A('GET', '/energy/totals')).data;
  check('acumulado del día', tot.pvWh >= 0 && tot.loadWh > 0 && typeof tot.gridCostCents === 'number', tot);
  const cut = await A('POST', '/energy/outage', { active: true });
  check('simular corte de red', cut.status === 200 && cut.data.outage && cut.data.now.gridW === 0 && cut.data.now.evW === 0 && cut.data.now.evAvailableW === 0 && cut.data.now.shedW > 0, cut.data?.now);
  const feed = (await A('GET', '/dashboard/feed')).data;
  check('novedad: corte de red', feed.some((f) => f.type === 'fail' && f.msg.startsWith('Corte de red')), feed.slice(0, 3));
  const back = await A('POST', '/energy/outage', { active: false });
  check('restablecer red', back.status === 200 && !back.data.outage, back.data?.outage);
  check('técnico no simula cortes', (await call((await login('tecnico@toborochi.bo')).accessToken, 'POST', '/energy/outage', { active: true }, tobId)).status === 403);
  check('EMS bloqueado sin SMART ENERGY', (await call(admin.accessToken, 'GET', '/energy/rules', null, motacuId)).status === 403);

  console.log('\nIndicadores');
  const an = await A('GET', '/analytics/condominium');
  check('indicadores del condominio', an.status === 200 && an.data.shortName === 'Toborochi' && an.data.admin.units === 36 && an.data.energy && an.data.ev, an.data && { short: an.data.shortName, units: an.data.admin?.units });
  check('cobranza entre 0 y 100 %', an.data.admin.collectionRate >= 0 && an.data.admin.collectionRate <= 1);
  const anM = await call(admin.accessToken, 'GET', '/analytics/condominium', null, motacuId);
  check('Motacú sin SMART ENERGY ni EV', anM.status === 200 && anM.data.energy === null && anM.data.ev === null && anM.data.gridWhToday > 0, anM.data && { energy: anM.data.energy, grid: anM.data.gridWhToday });
  check('residente no accede a indicadores', (await R('GET', '/analytics/condominium')).status === 403);
  check('administración local sin comparación corporativa', (await A('GET', '/analytics/organization')).status === 403);
  const cmp = await SA('GET', '/analytics/organization');
  check('comparación entre condominios (perfil corporativo)', cmp.status === 200 && cmp.data.length === 3 && cmp.data.some((x) => x.shortName === 'Cupesí'), cmp.data);

  console.log('\nApp: Reservar y Más (fase 6)');
  const G = (() => { let tk; return async (m, p, b) => { tk ??= (await login('guardia@toborochi.bo')).accessToken; return call(tk, m, p, b, tobId); }; })();
  const ag = await R('GET', '/agenda');
  check('agenda del condominio', ag.status === 200 && ag.data.length >= 8 && ag.data.some((e) => e.kind === 'ASAMBLEA' && e.agendaItems.length === 4), ag.data?.length);
  const act = ag.data.find((e) => e.kind === 'ACTIVIDAD' && !e.going);
  const go = await R('POST', `/agenda/${act.id}/going`, { going: true });
  check('¡Voy! agenda la actividad', go.status === 200 && go.data.going === true && go.data.goingCount >= 1, go.data);
  await R('POST', `/agenda/${act.id}/going`, { going: false });
  const aviso = ag.data.find((e) => e.kind === 'AVISO');
  check('los avisos no llevan ¡Voy!', (await R('POST', `/agenda/${aviso.id}/going`, { going: true })).status === 400);
  check('residente no publica en la agenda', (await R('POST', '/agenda', { kind: 'ACTIVIDAD', title: 'X', place: 'Y', startsAt: new Date().toISOString(), timeLabel: '10:00' })).status === 403);

  const pr = await R('PUT', '/notifications/preferences', { paquetes: false });
  check('avisos que querés recibir', pr.status === 200 && pr.data.paquetes === false && pr.data.pagos === true, pr.data);
  const resUnit = { id: residentUnitId };
  const before = (await R('GET', '/notifications')).data.length;
  const pk = await G('POST', '/parcels', { unitId: resUnit.id, description: 'Caja chica · prueba', photoFileId: (await uploadPng((await login('guardia@toborochi.bo')).accessToken, tobId)).id });
  check('paquete con código de retiro', pk.status === 201 && /^P-\d{4}$/.test(pk.data.pickupCode), pk.data);
  check('preferencia apagada: sin aviso de paquete', (await R('GET', '/notifications')).data.length === before);
  await R('PUT', '/notifications/preferences', { paquetes: true });
  const pu = await R('POST', `/parcels/${pk.data.id}/pickup`);
  check('retiro con el código desde la app', pu.status === 201 && pu.data.status === 'DELIVERED', pu.data);
  check('retiro repetido → 400', (await R('POST', `/parcels/${pk.data.id}/pickup`)).status === 400);

  const dl = await R('POST', '/access/passes', { kind: 'DELIVERY', visitorName: 'Salteñería del barrio', validFrom: new Date().toISOString(), validUntil: new Date(Date.now() + 2 * 3_600_000).toISOString(), deliveryMode: 'puerta' });
  check('autorizar delivery', dl.status === 201 && dl.data.kind === 'DELIVERY' && dl.data.deliveryMode === 'puerta', dl.data);

  const areas6 = (await R('GET', '/common-areas')).data;
  const churr = areas6.find((a) => a.name === 'Churrasquera');
  const d6 = new Date(Date.now() - 4 * 3_600_000 + 20 * 86_400_000).toISOString().slice(0, 10);
  const rv = await R('POST', '/reservations', { commonAreaId: churr.id, startsAt: new Date(`${d6}T18:00:00-04:00`).toISOString(), endsAt: new Date(`${d6}T23:00:00-04:00`).toISOString(), motive: 'Cumpleaños', guests: 15, honoree: 'Sofía, 8 años' });
  check('reserva con pase pa’ invitados', rv.status === 201 && rv.data.status === 'APPROVED' && !!rv.data.passCode && rv.data.guests === 15, rv.data);
  check('invitados por encima del cupo → 400', (await R('POST', '/reservations', { commonAreaId: churr.id, startsAt: new Date(`${d6}T11:00:00-04:00`).toISOString(), endsAt: new Date(`${d6}T16:00:00-04:00`).toISOString(), guests: 99 })).status === 400);
  const bk = await R('GET', `/common-areas/${churr.id}/booked?month=${d6.slice(0, 7)}`);
  check('calendario: turno ocupado', bk.status === 200 && bk.data.some((b) => b.date === d6 && b.slot === '18:00–23:00'), bk.data);
  const vp = await G('POST', '/access/validate', { code: rv.data.passCode });
  check('portería: pase de invitados fuera de turno', vp.status === 200 && vp.data.valid === false && /todavía no/.test(vp.data.message), vp.data);
  const cn = await R('POST', `/reservations/${rv.data.id}/cancel`);
  check('cancelar reserva anula el pase', cn.status === 201 && (await G('POST', '/access/validate', { code: rv.data.passCode })).data.message === 'Pase anulado por el residente');

  const cat = await R('GET', '/services');
  check('servicios pa’ tu casa (4 del hogar + 9 en las categorías nuevas)', cat.status === 200 && cat.data.length === 13, cat.data?.length);
  check('sin «Electricista y plomero» ni mascotas en servicios', !cat.data.some((x) => /Electricista y plomero|mascotas/i.test(x.name)));
  check('asistencia inmediata primero', cat.data[0].category === 'asistencia_inmediata' && ['mantenimiento_look', 'muebles_equipos'].every((k) => cat.data.some((x) => x.category === k)), cat.data.map((x) => x.category));
  const fuga = cat.data.find((x) => x.name === 'Fuga de agua');
  const nAdm = (await A('GET', '/notifications')).data.length;
  const ur = await R('POST', '/services/requests', { serviceId: fuga.id, notes: 'gotea bajo la pileta' });
  check('asistencia inmediata sin fecha ni hora', ur.status === 201 && ur.data.urgent === true && ur.data.time === 'Lo antes posible', ur.data);
  const admNote = (await A('GET', '/notifications')).data;
  check('administración recibe el aviso urgente', admNote.length > nAdm && admNote[0].title === '¡Asistencia inmediata!', admNote[0]);
  const pint = cat.data.find((x) => x.name === 'Pintura de ambientes');
  check('los demás servicios piden fecha y hora → 400', (await R('POST', '/services/requests', { serviceId: pint.id })).status === 400);
  check('categoría inválida → 400', (await A('POST', '/services', { name: 'Raro', provider: 'X SC', priceCents: 0, unitLabel: 'x', category: 'mascotas' })).status === 400);
  const lav = cat.data.find((x) => x.name.startsWith('Lavandería'));
  const tomorrow = new Date(Date.now() - 4 * 3_600_000 + 86_400_000).toISOString().slice(0, 10);
  const sr = await R('POST', '/services/requests', { serviceId: lav.id, date: tomorrow, time: '10:00', notes: 'dejar en portería' });
  check('pedir un servicio', sr.status === 201 && sr.data.status === 'SOLICITADO', sr.data);
  check('no se califica antes de confirmar', (await R('POST', `/services/requests/${sr.data.id}/rate`, { rating: 5 })).status === 400);
  const sc = await A('PATCH', `/services/requests/${sr.data.id}`, { status: 'CONFIRMADO' });
  check('administración confirma el pedido', sc.status === 200 && sc.data.status === 'CONFIRMADO');
  const bal0 = (await R('GET', `/finance/statement/${resUnit.id}`)).data;
  const rt = await R('POST', `/services/requests/${sr.data.id}/rate`, { rating: 5 });
  const bal1 = (await R('GET', `/finance/statement/${resUnit.id}`)).data;
  check('calificar carga el servicio a la cuenta', rt.status === 200 && rt.data.status === 'COMPLETADO' && rt.data.rating === 5 && bal1.balanceCents - bal0.balanceCents === lav.priceCents, { r: rt.data?.status, d: bal1?.balanceCents - bal0?.balanceCents });

  const cams = await R('GET', '/security/cameras');
  check('cámaras de áreas comunes (simuladas)', cams.status === 200 && cams.data.length === 5, cams.data?.length);
  check('visualización registrada', (await R('POST', '/security/cameras/porteria/view')).status === 200);
  const inc = await R('POST', '/security/incidents', { type: 'Persona sospechosa', detail: 'Merodeando el portón', cameraKey: 'porteria' });
  check('reportar a seguridad', inc.status === 201 && inc.data.cameraName === 'Portería principal' && inc.data.status === 'ABIERTO', inc.data);
  const gInc = await G('GET', '/security/incidents?status=ABIERTO');
  check('portería ve el reporte', gInc.status === 200 && gInc.data.some((i) => i.id === inc.data.id));
  const at = await G('POST', `/security/incidents/${inc.data.id}/attend`);
  check('portería lo atiende', at.status === 200 && at.data.status === 'ATENDIDO');
  check('residente no atiende reportes', (await R('POST', `/security/incidents/${inc.data.id}/attend`)).status === 403);
  const cur = await R('GET', '/condominiums/current');
  check('portería 24 horas en la configuración', cur.status === 200 && cur.data.settings.gateLabel === 'Interno 100', cur.data?.settings);
  await R('POST', '/notifications/read-all');
  check('notificaciones leídas al abrir', (await R('GET', '/notifications')).data.every((n) => n.readAt));

  console.log('\nApp: Verde Toborochi y Rincón de los velatacuses (fase 7)');
  const gs = await R('GET', '/green');
  check('captura estimada (inventario × factor + jóvenes a 5 kg)', gs.status === 200 && gs.data.captureKgYear === 2414 && gs.data.treeCount === 129 && gs.data.species.length === 8 && gs.data.trees.length === 6, gs.data && [gs.data.captureKgYear, gs.data.treeCount]);
  check('mes a mes y solar evitado desde las lecturas del EMS', gs.data.monthly.length === Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date()).slice(5, 7)) - 1 && (gs.data.monthly.length === 0 || gs.data.solarAvoidedKg > 0), [gs.data.monthly.length, gs.data.solarAvoidedKg]);
  const a014 = gs.data.trees.find((x) => x.code === 'A-014');
  const a021 = gs.data.trees.find((x) => x.code === 'A-021');
  check('árbol adoptado por Sofía', a014.kidName === 'Sofía' && a014.mine && !a021.kidName, a014);
  const td = await R('GET', `/green/trees/${a014.id}`);
  check('ficha: alturas y bitácora', td.status === 200 && td.data.heights.length === 3 && td.data.heights[2].m === 1.38 && td.data.log[0].text === 'Regó con 10 litros', td.data);
  check('el admin no cuida árboles ajenos', (await A('POST', `/green/trees/${a014.id}/care`, { kind: 'HOJAS' })).status === 403);

  const kp = await R('GET', '/kids/profiles');
  check('velatacuses registrados con consentimiento', kp.status === 200 && kp.data.map((k) => k.name).join() === 'Sofía,Mateo', kp.data);
  check('sin velatacuses registrados no entra al rincón', (await A('GET', '/kids')).status === 403);
  const kh = await R('GET', '/kids');
  check('rincón: videos, preguntas, normas e insignias', kh.status === 200 && kh.data.points === 140 && kh.data.videos.length === 4 && kh.data.quiz.length === 10 && kh.data.rules.length === 6 && kh.data.badgeCatalog.length === 4, kh.data && [kh.data.points, kh.data.videos.length]);
  check('la respuesta correcta no viaja a la app', kh.data.quiz.every((q) => !('answer' in q) && !('explain' in q)));
  check('registro de velatacú sin consentimiento → 400', (await R('POST', '/kids/profiles', { name: 'Lucas', age: 9 })).status === 400);
  const lucas = await R('POST', '/kids/profiles', { name: 'Lucas', age: 9, consent: true });
  check('registro con consentimiento del adulto', lucas.status === 201 && lucas.data.consentAt);
  check('revocar consentimiento', (await R('DELETE', `/kids/profiles/${lucas.data.id}`)).status === 204 && (await R('GET', '/kids/profiles')).data.length === 2);
  check('edad fuera del rango → 400', (await R('POST', '/kids/profiles', { name: 'Ana', age: 4, consent: true })).status === 400);

  const q0 = kh.data.quiz.find((q) => q.audience === 'changuito');
  const wrong = await R('POST', `/kids/quiz/${q0.id}/answer`, { option: 0 });
  check('respuesta incorrecta no suma', wrong.status === 201 && !wrong.data.correct && wrong.data.added === 0 && wrong.data.answer === 1, wrong.data);
  const right = await R('POST', `/kids/quiz/${q0.id}/answer`, { option: 1 });
  check('respuesta correcta suma 10', right.data.correct && right.data.points === 150 && right.data.explain.startsWith('¡Bien pues!'), right.data);
  check('video inexistente → 404', (await R('POST', '/kids/award', { reason: 'video', ref: 'x' })).status === 404);
  const vid = await R('POST', '/kids/award', { reason: 'video', ref: kh.data.videos[0].id });
  check('video completo suma 30', vid.status === 201 && vid.data.points === 180 && vid.data.why === 'video completo', vid.data);
  check('basura bien separada suma 5', (await R('POST', '/kids/award', { reason: 'waste' })).data.points === 185);
  check('el cliente no elige los puntos', (await R('POST', '/kids/award', { reason: 'bonus' })).status === 400);
  check('cambiar a jóvenes', (await R('PUT', '/kids/mode', { mode: 'joven' })).status === 200 && (await R('GET', '/kids')).data.mode === 'joven');
  await R('PUT', '/kids/mode', { mode: 'changuito' });

  const sofia = kp.data.find((k) => k.name === 'Sofía');
  const ad = await R('POST', `/green/trees/${a021.id}/adopt`, { kidId: sofia.id, nickname: 'Florcita' });
  check('adoptar con nombre', ad.status === 201 && ad.data.kidName === 'Sofía' && ad.data.log[0].text === 'Sofía lo adoptó y lo llamó “Florcita”' && ad.data.award.added === 25, ad.data);
  check('ganó la insignia «Amigo del jichi»', ad.data.award.points === 210 && ad.data.award.newBadges.includes('Amigo del jichi'), ad.data.award);
  check('aviso de la insignia', (await R('GET', '/notifications')).data.some((n) => n.body.includes('Amigo del jichi')));
  check('recordatorio de riego en la agenda', (await R('GET', '/agenda')).data.some((e) => e.kind === 'VERDE' && e.title === 'Regar el toborochi de Sofía' && e.going));
  check('un árbol tiene un solo guardián', (await R('POST', `/green/trees/${a021.id}/adopt`, { kidId: sofia.id })).status === 400);
  const rg = await R('POST', `/green/trees/${a021.id}/care`, { kind: 'REGAR' });
  check('regar suma 10 y marca el riego', rg.status === 201 && rg.data.award.added === 10 && rg.data.lastWateredAt, rg.data?.award);
  check('no se riega dos veces el mismo día', (await R('POST', `/green/trees/${a021.id}/care`, { kind: 'REGAR' })).status === 400);
  const ms = await R('POST', `/green/trees/${a021.id}/measure`, { heightM: 1.1 });
  check('medir altura', ms.status === 201 && ms.data.heightM === 1.1 && ms.data.log[0].text === 'Midió 1,10 m' && ms.data.heights.at(-1).m === 1.1, ms.data?.heights);
  check('altura fuera de rango → 400', (await R('POST', `/green/trees/${a021.id}/measure`, { heightM: 25 })).status === 400);

  const spList = (await A('GET', '/green/species')).data;
  const tob = spList.find((s) => s.key === 'toborochi');
  const sv = await A('PUT', '/green/species', { ...tob, id: undefined, kgPerYear: 24 });
  check('factor por especie configurable', sv.status === 200 && (await R('GET', '/green')).data.captureKgYear === 2414 + 12 * 2, sv.data);
  await A('PUT', '/green/species', { key: tob.key, name: tob.name, scientific: tob.scientific, color: tob.color, kgPerYear: 22 });
  check('residente no cambia factores', (await R('PUT', '/green/species', { key: 'x', name: 'X', scientific: 'x', color: '#000000', kgPerYear: 1 })).status === 403);
  const nt = await A('POST', '/green/admin/trees', { stage: 'JOVEN', code: 'A-099', speciesId: tob.id, area: 'Parque central', planted: '2026-11', heightM: 0.4 });
  check('cargar árbol joven', nt.status === 201 && nt.data.code === 'A-099' && (await R('GET', '/green')).data.trees.some((x) => x.code === 'A-099' && x.heightM === 0.4));
  check('código repetido → 400', (await A('POST', '/green/admin/trees', { stage: 'JOVEN', code: 'A-099', speciesId: tob.id, area: 'X' })).status === 400);
  await A('PATCH', `/green/admin/trees/${nt.data.id}`, { active: false });
  check('baja de árbol', !(await R('GET', '/green')).data.trees.some((x) => x.code === 'A-099'));
  check('contenido inválido → 400', (await A('POST', '/kids/content', { kind: 'QUIZ', audience: 'joven', title: '¿Pregunta?', data: { options: ['a', 'b'], answer: 3, explain: 'x' } })).status === 400);
  const nc = await A('POST', '/kids/content', { kind: 'NORMA', title: 'En el parque, la pelota sin golpear ventanas', data: { scene: 'plaza' } });
  check('publicar norma', nc.status === 201 && (await R('GET', '/kids')).data.rules.length === 7);
  await A('PATCH', `/kids/content/${nc.data.id}`, { active: false });
  check('ocultar contenido', (await R('GET', '/kids')).data.rules.length === 6);
  check('residente no publica contenido', (await R('POST', '/kids/content', { kind: 'NORMA', title: 'Xxxx', data: { scene: 'plaza' } })).status === 403);
  const lastOfPrev = new Date(Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date()).slice(0, 8) + '01') - 86_400_000).toISOString().slice(0, 10);
  const ems = await A('GET', `/energy/totals?date=${lastOfPrev}`);
  check('los agregados mensuales no alteran el día del EMS', ems.status === 200 && ems.data.pvWh < 1_000_000, ems.data?.pvWh);

  console.log('\nPlataforma');
  check('administración local no accede a Plataforma', (await A('GET', '/platform/condominiums')).status === 403);
  const pl = await SA('GET', '/platform/condominiums');
  const mot = pl.data.find((x) => x.name === 'Urbanización Motacú');
  check('organizaciones y paquetes', pl.status === 200 && pl.data.length === 3 && mot.package === 'SMART COMMUNITY' && pl.data.find((x) => x.shortName === 'Toborochi').package === 'SMART COMPLETE', pl.data?.map?.((x) => [x.shortName, x.package]));
  check('sin infraestructura: no se activa Energía', (await SA('PUT', `/platform/condominiums/${mot.id}/modules/SMART_ENERGY`, { enabled: true })).status === 409);
  check('módulo desconocido → 404', (await SA('PUT', `/platform/condominiums/${mot.id}/modules/XX`, { enabled: true })).status === 404);
  const off = await SA('PUT', `/platform/condominiums/${mot.id}/modules/ANALYTICS`, { enabled: false });
  check('desactivar Indicadores en Motacú', off.status === 200 && off.data.modules.ANALYTICS === false, off.data?.modules);
  check('módulo desactivado → 403', (await call(admin.accessToken, 'GET', '/analytics/condominium', null, motacuId)).status === 403);
  const on = await SA('PUT', `/platform/condominiums/${mot.id}/modules/ANALYTICS`, { enabled: true });
  check('reactivar Indicadores', on.status === 200 && on.data.modules.ANALYTICS === true);
  const offPay = await SA('PUT', `/platform/condominiums/${mot.id}/modules/PAY`, { enabled: false });
  check('sin Pagos, expensas bloqueadas', offPay.status === 200 && (await call(admin.accessToken, 'GET', '/finance/summary', null, motacuId)).status === 403);
  await SA('PUT', `/platform/condominiums/${mot.id}/modules/PAY`, { enabled: true });
  const au = await SA('GET', '/platform/audit?limit=5');
  check('auditoría de la organización', au.status === 200 && au.data.total > 0 && au.data.items.length <= 5 && au.data.items.some((x) => x.condominiumName === 'Motacú'), au.data?.items?.slice?.(0, 3));

  // ---------------- Fase 8: cobertura de todos los endpoints restantes ----------------
  console.log('\nCobertura completa (fase 8)');
  {
  check('salud del servicio', (await call(null, 'GET', '/health')).status === 200);
  const me = await A('GET', '/auth/me');
  check('perfil propio', me.status === 200 && me.data.email === 'admin@toborochi.bo', me.data?.email);
  check('condominios y organizaciones visibles', (await A('GET', '/condominiums')).status === 200 && (await SA('GET', '/organizations')).status === 200);
  check('auditoría del condominio', (await A('GET', '/audit')).status === 200);
  check('curva del EMS', (await A('GET', '/energy/curve')).status === 200);
  for (const p of ['/finance/charges', '/reservations', '/services/requests', '/smartcharge/reservations', '/smartcharge/sessions', '/smartcharge/tariff', '/users', '/access/passes', '/access/logs', '/green/admin/trees', '/kids/content'])
    check(`listado ${p}`, (await A('GET', p)).status === 200);
  check('mis unidades y preferencias', (await R('GET', '/units/mine')).data?.[0]?.code === 'C-07' && (await R('GET', '/notifications/preferences')).status === 200);

  // Usuarios: alta, contraseña, sesión y baja de acceso.
  const mail = `smoke${Date.now()}@toborochi.bo`;
  const nu = await A('POST', '/users', { email: mail, fullName: 'Usuario de prueba', role: 'CONTADOR', password: 'Prueba2026!' });
  check('alta de usuario con rol', nu.status === 201, nu.data);
  const nuLogin = await login(mail, 'Prueba2026!');
  const NU = (m, p, b) => call(nuLogin.accessToken, m, p, b, tobId);
  check('cambio de contraseña', (await NU('POST', '/auth/change-password', { currentPassword: 'Prueba2026!', newPassword: 'Nueva2026!x' })).status < 300 && !!(await login(mail, 'Nueva2026!x')).accessToken);
  check('cerrar sesión invalida el refresh', (await NU('POST', '/auth/logout', { refreshToken: nuLogin.refreshToken })).status < 300 && (await call(null, 'POST', '/auth/refresh', { refreshToken: nuLogin.refreshToken })).status === 401);
  const mem = (await A('GET', '/users')).data.find((u) => u.email === mail);
  const mid = mem?.membershipId;
  check('deshabilitar acceso', (await A('PATCH', `/users/memberships/${mid}`, { active: false })).status === 200 && (await NU('GET', '/finance/summary')).status === 403, mem);
  check('rehabilitar acceso', (await A('PATCH', `/users/memberships/${mid}`, { active: true })).status === 200 && (await NU('GET', '/finance/summary')).status === 200);

  // Unidades y residentes.
  const zu = await A('POST', '/units', { code: `Z-${String(Date.now()).slice(-4)}`, coefficient: 0.001 });
  check('alta de unidad', zu.status === 201 && (await A('GET', `/units/${zu.data.id}`)).data.code === zu.data.code, zu.data);
  const zr = await A('POST', `/units/${zu.data.id}/residents`, { email: `res${Date.now()}@toborochi.bo`, fullName: 'Inquilina de prueba', type: 'TENANT', password: 'Prueba2026!' });
  check('alta de residente', zr.status === 201, zr.data);
  const zrId = zr.data.residents?.find((r) => r.fullName === 'Inquilina de prueba')?.id;
  check('fin de residencia', (await A('POST', `/units/${zu.data.id}/residents/${zrId}/end`)).status < 300);

  // Cargos, rechazo y webhook firmado de la pasarela.
  const ch = await A('POST', '/finance/charges', { unitId: zu.data.id, type: 'MULTA', description: 'Multa de prueba', amountCents: 5000, dueDate: new Date(Date.now() + 7 * 86_400_000).toISOString() });
  check('cargo manual', ch.status === 201 && (await A('GET', `/finance/charges?unitId=${zu.data.id}`)).data.some((c) => c.description === 'Multa de prueba'), ch.data);
  const tp = await R('POST', '/finance/payments', { amountCents: 1234, method: 'TRANSFER', reference: 'SMOKE-RECHAZO' });
  check('rechazar pago con motivo', (await A('POST', `/finance/payments/${tp.data.id}/reject`, { reason: 'Comprobante ilegible' })).status < 300, tp.data);
  const co2 = await R('POST', '/finance/payments/checkout', { amountCents: 777, method: 'QR', concept: 'Pago de prueba' });
  const ref = co2.data.payment.reference;
  const hook = JSON.stringify({ reference: ref, amountCents: 777, status: 'PAID', providerTxId: 'TX-SMOKE' });
  const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? localEnvValue('PAYMENT_WEBHOOK_SECRET') ?? 'dev-webhook-secret';
  const sign = (b) => createHmac('sha256', secret).update(b).digest('hex');
  const wh = (sig) => fetch(API + '/finance/webhooks/simulado', { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': sig }, body: hook });
  check('webhook con firma inválida → 401', (await wh('00')).status === 401);
  const ok = await (await wh(sign(hook))).json();
  check('webhook firmado confirma el pago', ok.ok === true && (await R('GET', '/finance/payments')).data.some((p) => p.reference === ref && p.status === 'CONFIRMED'), ok);

  // Archivos y foto del árbol.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  const form = new FormData();
  form.append('file', new Blob([png], { type: 'image/png' }), 'arbol.png');
  const up = await (await fetch(API + '/files', { method: 'POST', headers: { authorization: `Bearer ${nuLogin.accessToken}`, 'x-condominium-id': tobId }, body: form })).json();
  check('subir archivo', !!up.id && !!up.url, up);
  check('descargar archivo', (await fetch(API + `/files/${up.id}`, { headers: { authorization: `Bearer ${nuLogin.accessToken}`, 'x-condominium-id': tobId } })).status === 200);
  const mineTree = (await R('GET', '/green')).data.trees.find((x) => x.mine);
  const ph = await R('POST', `/green/trees/${mineTree.id}/photo`, { photoUrl: up.url });
  check('foto del árbol suma 10', ph.status === 201 && ph.data.photoUrl === up.url && ph.data.award.added === 10, ph.data?.award);

  // SMART CHARGE: cargadores, comandos, fallas, packs y tarifa.
  const nc2 = await A('POST', '/smartcharge/chargers', { name: 'EV-99', chargePointId: `SMOKE-${Date.now()}`, maxPowerKw: 7.4, connectors: [{ connectorNumber: 1, type: 'TYPE2', maxPowerKw: 7.4 }] });
  check('alta de cargador', nc2.status === 201, nc2.data);
  const cp01 = (await A('GET', '/smartcharge/chargers')).data.find((c) => c.chargePointId === 'TOBOROCHI-CP01');
  check('comando remoto por OCPP', (await A('POST', `/smartcharge/chargers/${cp01.id}/command`, { action: 'ENABLE' })).status < 300);
  const fl = await A('POST', `/smartcharge/chargers/${nc2.data.id}/fault`, { message: 'Prueba de falla' });
  check('reportar falla', fl.status < 300, fl.data);
  check('reparar cargador', (await A('POST', `/smartcharge/chargers/${nc2.data.id}/repair`)).status < 300);
  const npk = await A('POST', '/smartcharge/packs', { name: 'Pack prueba', energyWh: 10000, priceCents: 1500 });
  check('alta y baja de pack', npk.status === 201 && (await A('PUT', `/smartcharge/packs/${npk.data.id}`, { name: 'Pack prueba', energyWh: 10000, priceCents: 1500, active: false })).status === 200, npk.data);
  const tf = (await A('GET', '/smartcharge/tariff')).data;
  check('tarifa configurable', (await A('PUT', '/smartcharge/tariff', { centsPerKwh: tf.centsPerKwh, solarCentsPerKwh: tf.solarCentsPerKwh, solarStartHour: tf.solarStartHour, solarEndHour: tf.solarEndHour })).status === 200, tf);

  // Comunidad: publicaciones, áreas, aprobación de reservas, servicios, agenda, avisos y accesos.
  const an = (await A('GET', '/announcements')).data[0];
  check('editar publicación', (await A('PATCH', `/announcements/${an.id}`, { progress: 50 })).status === 200);
  const ar = await A('POST', '/common-areas', { name: `Quincho prueba ${Date.now() % 1000}`, capacity: 12, priceCents: 0, requiresApproval: true, openTime: '08:00', closeTime: '22:00' });
  check('alta y edición de área', ar.status === 201 && (await A('PATCH', `/common-areas/${ar.data.id}`, { capacity: 15 })).status === 200, ar.data);
  // Fotos del área (panel web → app): URLs http(s), la primera es la portada; el residente las ve y no las edita.
  const arPh = await A('PATCH', `/common-areas/${ar.data.id}`, { photos: [`${up.url}`, `${API}/files/otra`] });
  const arSeen = (await R('GET', '/common-areas')).data.find((a) => a.id === ar.data.id);
  check('fotos del área: el admin las carga y el residente las ve en orden', arPh.status === 200 && arSeen?.photos?.[0] === up.url && arSeen.photos.length === 2, arPh.data);
  check('fotos del área: rechaza texto que no es URL', (await A('PATCH', `/common-areas/${ar.data.id}`, { photos: ['salon.jpg'] })).status === 400);
  check('fotos del área: el residente no puede editarlas', (await R('PATCH', `/common-areas/${ar.data.id}`, { photos: [] })).status === 403);
  const d5 = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz' }).format(new Date(Date.now() + 5 * 86_400_000));
  const rq = await R('POST', '/reservations', { commonAreaId: ar.data.id, startsAt: `${d5}T10:00:00-04:00`, endsAt: `${d5}T12:00:00-04:00` });
  const ap = await A('PATCH', `/reservations/${rq.data.id}/status`, { status: 'APPROVED' });
  check('aprobar reserva pendiente', rq.data.status === 'PENDING' && ap.status === 200 && ap.data.status === 'APPROVED', [rq.data?.status, ap.data?.status]);
  const sv2 = await A('POST', '/services', { name: 'Servicio de prueba', provider: 'Proveedor SC', priceCents: 1000, unitLabel: 'por visita', icon: 'serv' });
  check('alta y pausa de servicio', sv2.status === 201 && (await A('PATCH', `/services/${sv2.data.id}`, { active: false })).status === 200, sv2.data);
  const ev2 = await A('POST', '/agenda', { kind: 'ACTIVIDAD', title: 'Actividad de prueba', place: 'Plaza', startsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(), timeLabel: '10:00' });
  check('editar y quitar de la agenda', (await A('PATCH', `/agenda/${ev2.data.id}`, { place: 'Parque central' })).status === 200 && (await A('DELETE', `/agenda/${ev2.data.id}`)).status < 300);
  const nn = (await R('GET', '/notifications')).data[0];
  check('marcar aviso leído y registrar dispositivo', (await R('POST', `/notifications/${nn.id}/read`)).status < 300 && (await R('POST', '/notifications/devices', { token: 'ExponentPushToken[smoke]', platform: 'android' })).status < 300);
  const vp = await R('POST', '/access/passes', { kind: 'VISIT', visitorName: 'Visita a revocar', validFrom: new Date().toISOString(), validUntil: new Date(Date.now() + 3_600_000).toISOString() });
  check('revocar pase', (await R('POST', `/access/passes/${vp.data.id}/revoke`)).status < 300 && (await R('GET', '/access/passes?mine=true')).data.find((p) => p.id === vp.data.id)?.status === 'REVOKED', vp.data);

  // Plataforma: organización, condominio, módulos y configuración del condominio actual.
  const org = await SA('POST', '/organizations', { name: `Org prueba ${Date.now() % 10000}` });
  check('alta de organización', org.status === 201, org.data);
  const cn = await SA('POST', '/condominiums', { organizationId: org.data.id, name: 'Condominio de prueba', city: 'Santa Cruz' });
  check('alta de condominio', cn.status === 201, cn.data);
  check('módulos del condominio actual', (await A('PATCH', '/condominiums/current/modules', { key: 'ANALYTICS', enabled: true })).status === 200);
  check('configuración del condominio actual', (await A('PATCH', '/condominiums/current/settings', { graceDays: 5 })).status === 200);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
