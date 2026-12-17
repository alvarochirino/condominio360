/**
 * Datos de demostración. Todos los nombres, correos y montos son ficticios.
 * Las tarifas, precios de packs y recargos son VALORES DE EJEMPLO: deben aprobarse
 * según el reglamento interno de cada condominio y la tarifa vigente de la distribuidora.
 *
 * Usuarios (contraseña: Demo2026!):
 *   superadmin@condominio360.bo   Superadministrador
 *   admin@toborochi.bo            Administración – Condominio Toborochi
 *   contador@toborochi.bo         Contador
 *   guardia@toborochi.bo          Guardia de portería
 *   tecnico@toborochi.bo          Técnico de mantenimiento
 *   residente@toborochi.bo        Copropietaria Casa C-07 (RFID: RFID-C07-0001)
 *   vecino@toborochi.bo           Inquilino Casa C-12
 *   propietario.cNN@toborochi.bo  Propietarios de las 36 casas C-01 … C-36
 *   propietario.dNNN@cupesi.bo    Propietarios de Torre Cupesí (48 deptos.)
 *   propietario.lNN@motacu.bo     Propietarios de Urbanización Motacú (30 lotes)
 *
 * Condominios (DEF del prototipo admin, misma organización):
 *   Condominio Toborochi    SMART COMPLETE: 36 casas, 6 cargadores, FV 60 kWp + BESS 100 kWh (simulado)
 *   Torre Cupesí            SMART COMPLETE: 48 deptos., 4 cargadores (sin simulador), FV 40 kWp + BESS 60 kWh
 *   Urbanización Motacú     SMART COMMUNITY: 30 lotes, sin cargadores ni FV
 */
import { PrismaClient, type ModuleKey } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { prorate } from '../src/modules/finance/ledger';
import { ECO_DEFAULT_ACTIONS, impact } from '../src/modules/green/eco';
import { DEFAULT_PRINCIPLES } from '../src/modules/green/kids-principles';
import { DEFAULT_SERVICES, DEFAULT_TIPS, DEFAULT_VETS, doseSchedule, lpInstant } from '../src/modules/pets/pets';

const prisma = new PrismaClient();
const PASSWORD = 'Demo2026!';

function period(offsetMonths = 0) {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + offsetMonths);
  return d.toISOString().slice(0, 7);
}

async function main() {
  const hash = await bcrypt.hash(PASSWORD, 10);
  const user = (email: string, fullName: string, phone?: string, isSuperAdmin = false) =>
    prisma.user.upsert({
      where: { email },
      create: { email, fullName, phone, passwordHash: hash, isSuperAdmin },
      update: {},
    });

  // ---------- Organización ----------
  const org =
    (await prisma.organization.findFirst({ where: { name: 'ARQPLAN Administración (demo)' } })) ??
    (await prisma.organization.create({
      data: { name: 'ARQPLAN Administración (demo)', email: 'contacto@arqplan.demo', phone: '+591 3 000 0000' },
    }));

  // ---------- Condominio Toborochi (con SMART CHARGE) ----------
  let condo = await prisma.condominium.findFirst({ where: { name: 'Condominio Toborochi' } });
  if (!condo) {
    condo = await prisma.condominium.create({
      data: {
        organizationId: org.id,
        name: 'Condominio Toborochi',
        address: 'Urubó, Porongo',
        monthlyBudgetCents: 5_400_000, // Bs 54.000 / mes (ejemplo del prototipo)
        dueDay: 10,
        lateFeePercent: 0, // definir según reglamento interno
        graceDays: 5,
        modules: {
          create: [
            { key: 'CORE', enabled: true },
            { key: 'COMMUNITY', enabled: true },
            { key: 'PAY', enabled: true },
            { key: 'ACCESS', enabled: true },
            { key: 'SMART_CHARGE', enabled: true },
            { key: 'SMART_ENERGY', enabled: true },
            { key: 'FACILITY', enabled: true },
            { key: 'ANALYTICS', enabled: true },
            { key: 'PETS', enabled: true },
          ],
        },
      },
    });
  }
  const cid = condo.id;
  // Toborochi es "SMART COMPLETE" en el prototipo admin: también tiene SMART ENERGY (FV + BESS, datos simulados).
  await prisma.condominiumModule.upsert({
    where: { condominiumId_key: { condominiumId: cid, key: 'SMART_ENERGY' } },
    create: { condominiumId: cid, key: 'SMART_ENERGY', enabled: true },
    update: { enabled: true },
  });

  const superadmin = await user('superadmin@condominio360.bo', 'Superadministración CONDOMINIO 360', undefined, true);
  const admin = await user('admin@toborochi.bo', 'Lucía Áñez (Administración)', '+591 70000001');
  const contador = await user('contador@toborochi.bo', 'Marco Suárez (Contador)', '+591 70000002');
  const guardia = await user('guardia@toborochi.bo', 'Juan Vaca (Portería)', '+591 70000003');
  const tecnico = await user('tecnico@toborochi.bo', 'Pedro Justiniano (Técnico)', '+591 70000004');
  const residente = await user('residente@toborochi.bo', 'Carla Rivero', '+591 70000005');
  const vecino = await user('vecino@toborochi.bo', 'Diego Paz', '+591 70000006');

  const memberships: [string, 'SUPER_ADMIN' | 'ADMINISTRADOR' | 'CONTADOR' | 'GUARDIA' | 'TECNICO' | 'RESIDENTE'][] = [
    [superadmin.id, 'SUPER_ADMIN'],
    [admin.id, 'ADMINISTRADOR'],
    [contador.id, 'CONTADOR'],
    [guardia.id, 'GUARDIA'],
    [tecnico.id, 'TECNICO'],
    [residente.id, 'RESIDENTE'],
    [vecino.id, 'RESIDENTE'],
  ];
  for (const [userId, role] of memberships) {
    await prisma.membership.upsert({
      where: { userId_condominiumId_role: { userId, condominiumId: cid, role } },
      create: { userId, condominiumId: cid, role },
      update: {},
    });
  }

  // ---------- Copropietarios y unidades: 36 casas del prototipo admin (mkTenant, utype 'Casa') ----------
  // Generador determinístico: el mismo seed produce siempre las mismas superficies, nombres y pagos.
  let s = 20261127;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const FIRST = ['Mariana', 'Carlos', 'Lucía', 'Jorge', 'Valeria', 'Rodrigo', 'Daniela', 'Fernando', 'Paola', 'Ricardo', 'Gabriela', 'Andrés', 'Camila', 'Marcelo', 'Natalia', 'Sergio', 'Carla', 'Diego', 'Verónica', 'Hugo', 'Sofía', 'Mauricio'];
  const LAST = ['Suárez', 'Rojas', 'Vaca', 'Gutiérrez', 'Justiniano', 'Áñez', 'Saucedo', 'Roca', 'Melgar', 'Paz', 'Antelo', 'Ribera', 'Moreno', 'Chávez', 'Hurtado', 'Egüez', 'Parada', 'Salvatierra', 'Landívar', 'Cuéllar'];
  const plain = (x: string) => x.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const houses = Array.from({ length: 36 }, (_, i) => {
    const code = `C-${String(i + 1).padStart(2, '0')}`;
    const areaM2 = 180 + Math.round(rnd() * 140);
    const owner = `${pick(FIRST)} ${pick(LAST)} ${pick(LAST)}`;
    const tenant = rnd() < 0.24;
    return { code, areaM2, owner, tenant };
  });
  const totalArea = houses.reduce((a, h) => a + h.areaM2, 0);
  const unitByCode = new Map<string, { id: string; coefficient: number }>();
  for (const h of houses) {
    const coefficient = Number((h.areaM2 / totalArea).toFixed(6));
    const u = await prisma.unit.upsert({
      where: { condominiumId_code: { condominiumId: cid, code: h.code } },
      create: { condominiumId: cid, code: h.code, areaM2: h.areaM2, coefficient, parkingSpots: [`P-${h.code}-1`, `P-${h.code}-2`] },
      update: {},
    });
    unitByCode.set(h.code, { id: u.id, coefficient: Number(u.coefficient) });
  }
  const c07 = await prisma.unit.findUniqueOrThrow({ where: { condominiumId_code: { condominiumId: cid, code: 'C-07' } } });
  const c12 = await prisma.unit.findUniqueOrThrow({ where: { condominiumId_code: { condominiumId: cid, code: 'C-12' } } });

  // Propietarios (C-07 es la cuenta de demostración residente@) e inquilinos.
  const linkResident = async (unitId: string, userId: string, type: 'OWNER' | 'TENANT', rfidTag?: string) => {
    await prisma.unitResident.upsert({
      where: { unitId_userId: { unitId, userId } },
      create: { unitId, userId, type, isPrimary: true, rfidTag },
      update: {},
    });
    await prisma.membership.upsert({
      where: { userId_condominiumId_role: { userId, condominiumId: cid, role: 'RESIDENTE' } },
      create: { userId, condominiumId: cid, role: 'RESIDENTE' },
      update: {},
    });
  };
  for (const h of houses) {
    const unitId = unitByCode.get(h.code)!.id;
    if (h.code === 'C-07') {
      await linkResident(unitId, residente.id, 'OWNER', 'RFID-C07-0001');
      continue;
    }
    const slug = h.code.toLowerCase().replace('-', '');
    const owner = await user(`propietario.${slug}@toborochi.bo`, h.owner);
    await linkResident(unitId, owner.id, 'OWNER');
    if (h.tenant && h.code !== 'C-12') {
      const [n, l] = [pick(FIRST), pick(LAST)];
      const t = await user(`inquilino.${slug}.${plain(l)}@toborochi.bo`, `${n} ${l}`);
      await linkResident(unitId, t.id, 'TENANT');
    }
  }
  await linkResident(c12.id, vecino.id, 'TENANT'); // Diego Paz, inquilino de C-12

  // Libro de expensas: dos períodos (ordinaria emitida el 5; pagos del 8 al 25), como `mkTenant`.
  const METHODS = ['QR', 'TRANSFER', 'CARD', 'EWALLET'] as const;
  const MES = ['ene.', 'feb.', 'mar.', 'abr.', 'may.', 'jun.', 'jul.', 'ago.', 'sep.', 'oct.', 'nov.', 'dic.'];
  const perLabel = (p: string) => `${MES[Number(p.slice(5)) - 1]} ${p.slice(0, 4)}`;
  const budget = condo.monthlyBudgetCents;
  const expensa = new Map(
    prorate(budget, houses.map((h) => ({ id: h.code, coefficient: unitByCode.get(h.code)!.coefficient }))).map((s) => [s.unitId, s.amountCents]),
  );
  for (const [p, payRate, confirmRate] of [
    [period(-2), 0.88, 1],
    [period(-1), 0.64, 0.7],
  ] as const) {
    const [y, m] = p.split('-').map(Number);
    for (const h of houses) {
      const u = unitByCode.get(h.code)!;
      const amount = expensa.get(h.code)!;
      const paidDay = 8 + Math.floor(rnd() * 18);
      const roll = rnd();
      const method = pick([...METHODS]);
      const confirmed = rnd() < confirmRate || method === 'CARD';
      // C-07: período anterior pagado y el activo pendiente (flujo de pago de la app residente).
      const pays = h.code === 'C-07' ? p === period(-2) : roll < payRate;
      if (await prisma.charge.findFirst({ where: { unitId: u.id, type: 'EXPENSA', period: p } })) continue;
      const charge = await prisma.charge.create({
        data: {
          condominiumId: cid,
          unitId: u.id,
          type: 'EXPENSA',
          period: p,
          description: `Expensa ordinaria ${perLabel(p)}`,
          amountCents: amount,
          dueDate: new Date(Date.UTC(y, m - 1, condo.dueDay, 27, 59)),
          createdAt: new Date(`${p}-05T12:00:00-04:00`),
          paidCents: pays && confirmed ? amount : 0,
          status: pays && confirmed ? 'PAID' : 'PENDING',
        },
      });
      if (!pays) continue;
      const paidAt = new Date(`${p}-${String(paidDay).padStart(2, '0')}T${String(9 + (paidDay % 9)).padStart(2, '0')}:30:00-04:00`);
      await prisma.payment.create({
        data: {
          condominiumId: cid,
          unitId: u.id,
          amountCents: amount,
          method: h.code === 'C-07' ? 'TRANSFER' : method,
          status: confirmed ? 'CONFIRMED' : 'PENDING',
          reference: `Pago expensa ${perLabel(p)}`,
          paidAt,
          confirmedAt: confirmed ? paidAt : null,
          confirmedById: confirmed ? contador.id : null,
          createdById: h.code === 'C-07' ? residente.id : admin.id,
          ...(confirmed ? { allocations: { create: { chargeId: charge.id, amountCents: amount } } } : {}),
        },
      });
    }
  }

  // ---------- Áreas comunes y reglamento por área (AREAS del prototipo) ----------
  const areas = [
    { name: 'Piscina', maxPerSlot: 6, priceCents: 0, depositCents: 0, slots: ['08:00–12:00', '12:00–16:00', '16:00–20:00'], rules: 'Cupo de 6 reservas por turno; menores con adulto.', capacity: 10, description: 'Hasta 10 invitados; velatacuses siempre con un adulto.' },
    { name: 'Churrasquera', maxPerSlot: 1, priceCents: 15_000, depositCents: 20_000, slots: ['11:00–16:00', '18:00–23:00'], rules: 'Garantía devuelta tras inspección; ruido hasta 23:00.', capacity: 20, description: 'Parrilla, mesón y galería. Pa’ la churrasqueada del domingo.' },
    { name: 'Salón de eventos', maxPerSlot: 1, priceCents: 45_000, depositCents: 50_000, slots: ['10:00–15:00', '18:00–00:00'], rules: 'Máximo 60 personas; limpieza incluida.', capacity: 60, description: 'Cocina equipada, 8 mesas, sonido y baños. Pa’l cumple como debe ser.' },
    { name: 'Cancha polifuncional', maxPerSlot: 1, priceCents: 4_000, depositCents: 0, slots: ['07:00–09:00', '17:00–19:00', '19:00–21:00'], rules: 'Iluminación nocturna incluida en la tarifa.' },
    { name: 'Gimnasio', maxPerSlot: 4, priceCents: 0, depositCents: 0, slots: ['06:00–09:00', '17:00–20:00', '20:00–22:00'], rules: 'Cupo de 4 por turno.' },
  ];
  const areaIds = new Map<string, string>();
  for (const a of areas) {
    const openTime = a.slots.map((x) => x.slice(0, 5)).sort()[0];
    const ends = a.slots.map((x) => x.slice(6));
    const closeTime = ends.includes('00:00') ? '23:59' : ends.sort().at(-1)!;
    const data = { ...a, requiresApproval: false, openTime, closeTime, active: true };
    const exists = await prisma.commonArea.findFirst({ where: { condominiumId: cid, name: a.name } });
    const row = exists
      ? await prisma.commonArea.update({ where: { id: exists.id }, data })
      : await prisma.commonArea.create({ data: { ...data, condominiumId: cid, photos: [] } });
    areaIds.set(a.name, row.id);
  }
  // Áreas de versiones anteriores del seed que no están en el prototipo.
  await prisma.commonArea.updateMany({
    where: { condominiumId: cid, name: { notIn: areas.map((a) => a.name) } },
    data: { active: false },
  });

  // Próximas reservas (4, días +1 a +4) y su cargo cuando el área tiene tarifa.
  if ((await prisma.reservation.count({ where: { condominiumId: cid } })) === 0) {
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' });
    for (let i = 0; i < 4; i++) {
      const a = pick(areas.slice(0, 4));
      const h = pick(houses);
      const slot = pick(a.slots);
      const day = new Date(new Date(`${today}T12:00:00-04:00`).getTime() + (i + 1) * 86_400_000).toISOString().slice(0, 10);
      const startsAt = new Date(`${day}T${slot.slice(0, 5)}:00-04:00`);
      let endsAt = new Date(`${day}T${slot.slice(6)}:00-04:00`);
      if (endsAt <= startsAt) endsAt = new Date(endsAt.getTime() + 86_400_000);
      const unitId = unitByCode.get(h.code)!.id;
      const r = await prisma.reservation.create({
        data: { condominiumId: cid, commonAreaId: areaIds.get(a.name)!, unitId, userId: admin.id, startsAt, endsAt, status: 'APPROVED' },
      });
      if (a.priceCents > 0) {
        await prisma.charge.create({
          data: {
            condominiumId: cid,
            unitId,
            type: 'RESERVA',
            period: `RES-${r.id}`,
            description: `Reserva ${a.name} ${day}`,
            amountCents: a.priceCents,
            dueDate: startsAt,
          },
        });
      }
    }
  }

  // ---------- Accesos y paquetería del día (visits/pkgs del prototipo) ----------
  const nowMs = Date.now();
  const todayLP = new Date(nowMs - 4 * 3_600_000).toISOString().slice(0, 10);
  const atToday = (min: number, back: number) => {
    const t = new Date(`${todayLP}T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00-04:00`);
    return t.getTime() < nowMs ? t : new Date(nowMs - back * 60_000);
  };
  const code = () => 'C360-' + Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(rnd() * 32)]).join('');
  if ((await prisma.accessPass.count({ where: { condominiumId: cid } })) === 0) {
    const visits = [
      ['Rosa Cuéllar', 'VISIT', true],
      ['Courier Express', 'DELIVERY', true],
      ['Hidrotec Oriente', 'PROVIDER', false],
      ['Mudanzas Oriente', 'MOVING', false],
    ] as const;
    for (const [i, [visitorName, kind, inside]] of visits.entries()) {
      const h = pick(houses);
      const from = atToday(8 * 60 + i * 70, 40 - i * 10);
      const plate = kind === 'DELIVERY' ? null : `${3000 + Math.floor(rnd() * 6999)}${pick(['ABC', 'KTR', 'PLM', 'GHD'])}`;
      const pass = await prisma.accessPass.create({
        data: {
          condominiumId: cid,
          unitId: unitByCode.get(h.code)!.id,
          createdById: admin.id,
          code: code(),
          kind,
          visitorName,
          vehiclePlate: plate,
          // El registro del prototipo lista en orden de carga: la primera visita del día queda arriba.
          createdAt: new Date(nowMs - i * 1000),
          validFrom: from,
          validUntil: new Date(Math.max(from.getTime(), nowMs) + 6 * 3_600_000),
          uses: inside ? 1 : 0,
          status: inside ? 'USED' : 'ACTIVE',
        },
      });
      if (inside) {
        await prisma.accessLog.create({
          data: { condominiumId: cid, accessPassId: pass.id, direction: 'IN', visitorName, vehiclePlate: plate, guardId: guardia.id, createdAt: from },
        });
      }
    }
  }
  if ((await prisma.parcel.count({ where: { condominiumId: cid } })) === 0) {
    const pkgs = ['Caja mediana · Courier Express', 'Sobre · DHL', 'Bolsa · Delivery farmacia'];
    for (const [i, description] of pkgs.entries()) {
      const h = pick(houses);
      const receivedAt = atToday(9 * 60 + i * 55, 30 - i * 10);
      await prisma.parcel.create({
        data: {
          condominiumId: cid,
          unitId: unitByCode.get(h.code)!.id,
          description,
          receivedById: guardia.id,
          receivedAt,
          ...(i === 0 ? { status: 'DELIVERED' as const, deliveredAt: new Date(Math.min(nowMs, receivedAt.getTime() + 20 * 60_000)) } : {}),
        },
      });
    }
  }

  // ---------- Publicaciones del carrusel de la app (DEF_SLIDES del prototipo de la app) ----------
  {
    // Fechas del mes que viene, como la expensa de diciembre del prototipo (emisión 5, vence 10, recargo 16).
    const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const [ny, nm] = new Date().toLocaleDateString('en-CA', { timeZone: 'America/La_Paz' }).split('-').map(Number);
    const next = nm % 12; // índice 0–11 del mes siguiente
    const mes = MESES[next];
    const m3 = mes.slice(0, 3);
    const nextYear = nm === 12 ? ny + 1 : ny;
    const at = (day: number, h = 12) => new Date(Date.UTC(nextYear, next, day, h + 4));
    const salonId = areaIds.get('Salón de eventos')!;
    const slides = [
      { type: 'PAGO' as const, art: 'cal', title: `Expensa de ${mes}: pagá hasta el 10`, body: 'Se emite el viernes 5. Pagá por la app con QR, tarjeta o transferencia.', ctaLabel: 'Pagar ahorita', ctaAction: 'pay', dates: [{ label: `5 ${m3}`, text: 'Emisión' }, { label: `10 ${m3}`, text: 'Vence', hot: true }, { label: `16 ${m3}`, text: 'Recargo según reglamento' }] },
      { type: 'ALQUILER' as const, art: 'salon', title: `Salón de eventos con fechas libres en ${mes}`, body: 'Bs 450 por turno · hasta 60 personas · pa’ la cena de fin de año de la familia.', ctaLabel: 'Ver fechas', ctaAction: `reserve:${salonId}` },
      { type: 'OBRA' as const, art: 'solar', title: 'Ampliación del techo solar', body: `20 kWp nuevos sobre la galería de la churrasquera. Fin estimado: 15 de ${mes}.`, progress: 65, ctaAction: 'detail', details: ['Estructura metálica instalada', 'Montaje de paneles en curso', 'Conexión del inversor y pruebas'], responsible: 'ARQPLAN SOLAR O&M' },
      { type: 'EVENTO' as const, art: 'navidad', title: 'Encendido del árbol navideño', body: `Sábado 12 de ${mes}, 19:00 · plaza de ingreso · traé tu cuñapé y tu buena onda.`, ctaLabel: '¡Voy!', ctaAction: 'event', startsAt: at(12, 19) },
      { type: 'ALQUILER' as const, art: 'deposito', title: 'Depósito 2 en alquiler', body: `12 m² junto al parqueo común · Bs 250 al mes · libre desde el 1 de ${mes}.`, ctaLabel: 'Me interesa', ctaAction: 'interest' },
      { type: 'OBRA' as const, art: 'bombas', title: 'Mantenimiento de bombas y tanque elevado', body: `Martes 8 de ${mes} · corte de agua de 09:00 a 13:00. Guardá agua la noche anterior.`, progress: 20, ctaAction: 'detail', details: ['Compra de repuestos lista', `Cambio de sellos y válvulas el 8 de ${mes}`, 'Limpieza y desinfección del tanque'], responsible: 'Hidrotec Oriente', startsAt: at(8, 9) },
      { type: 'EVENTO' as const, art: 'plantaton', title: 'Plantatón: 20 tajibos nuevos', body: `Domingo 6 de ${mes}, 10:00 · borde del curichi · cada familia planta uno con sus velatacuses.`, ctaLabel: '¡Voy!', ctaAction: 'event', startsAt: at(6, 10) },
    ];
    // Publicaciones de demostración de versiones anteriores del seed.
    await prisma.announcement.deleteMany({
      where: { condominiumId: cid, title: { in: ['Expensas de este mes', 'Salón de eventos disponible', 'Plantatón Verde Toborochi'] } },
    });
    for (const [i, sl] of slides.entries()) {
      const exists = await prisma.announcement.findFirst({ where: { condominiumId: cid, OR: [{ title: sl.title }, { art: sl.art }] } });
      const data = { ...sl, sortOrder: i + 1, visible: true };
      if (exists) await prisma.announcement.update({ where: { id: exists.id }, data });
      else await prisma.announcement.create({ data: { ...data, condominiumId: cid } });
    }
  }

  // ---------- Fase 6: comunidad (prototipo app: pkgs, visits, events, SERV, services) ----------
  {
    const DAYF = 86_400_000;
    const dayLP = (off: number) => new Date(nowMs - 4 * 3_600_000 + off * DAYF).toISOString().slice(0, 10);
    const at = (off: number, hm: string) => new Date(`${dayLP(off)}T${hm}:00-04:00`);
    // Paquetes de C-07 con su código de retiro.
    if ((await prisma.parcel.count({ where: { unitId: c07.id, pickupCode: { not: null } } })) === 0) {
      await prisma.parcel.create({ data: { condominiumId: cid, unitId: c07.id, carrier: 'Courier Express', description: 'Caja mediana · Courier Express', receivedById: guardia.id, receivedAt: atToday(9 * 60 + 12, 20), pickupCode: 'P-4821' } });
      await prisma.parcel.create({ data: { condominiumId: cid, unitId: c07.id, carrier: 'DHL', description: 'Sobre · DHL', receivedById: guardia.id, receivedAt: at(-1, '17:40'), status: 'DELIVERED', deliveredAt: at(-1, '18:05'), deliveredTo: 'Carla Rivero', pickupCode: 'P-4790' } });
    }
    let pc = 5000;
    for (const p of await prisma.parcel.findMany({ where: { condominiumId: cid, pickupCode: null } })) {
      await prisma.parcel.update({ where: { id: p.id }, data: { pickupCode: `P-${pc++}` } });
    }
    // Visita autorizada de C-07.
    if ((await prisma.accessPass.count({ where: { unitId: c07.id, visitorName: 'Lucía Antelo' } })) === 0) {
      const from = at(0, '19:00');
      await prisma.accessPass.create({ data: { condominiumId: cid, unitId: c07.id, createdById: residente.id, code: code(), kind: 'VISIT', visitorName: 'Lucía Antelo', validFrom: from, validUntil: new Date(from.getTime() + 6 * 3_600_000) } });
    }
    // Agenda del condominio (fechas relativas a hoy, como el prototipo respecto de su «hoy»).
    if ((await prisma.communityEvent.count({ where: { condominiumId: cid } })) === 0) {
      const evs: [number, string, string, string, 'ACTIVIDAD' | 'AVISO' | 'ASAMBLEA' | 'VERDE', boolean, string[]?][] = [
        [1, '08:00', 'Yoga al aire libre', 'Parque central · traé tu matecito', 'ACTIVIDAD', true],
        [1, '10:00–12:00', 'Fumigación de áreas verdes', 'Todo el condominio · dejá tus mascotas adentro', 'AVISO', false],
        [2, '16:00', 'Torneo de fulbito interbloques', 'Cancha polifuncional', 'ACTIVIDAD', false],
        [2, '09:00', 'Riego y cuidado de árboles con los velatacuses', 'Sendero norte · guardianes del toborochi', 'VERDE', true],
        [5, '19:30', 'Asamblea ordinaria de copropietarios', 'Salón de eventos y en línea', 'ASAMBLEA', false, ['Informe de gestión y estados financieros', 'Presupuesto 2027', 'Más paneles solares y cargadores para motos', 'Varios']],
        [8, '09:00–13:00', 'Feria de emprendedores: cuñapé, masaco y más', 'Salón de eventos', 'ACTIVIDAD', false],
        [11, '09:00–13:00', 'Corte programado de agua', 'Mantenimiento de bombas y tanque elevado', 'AVISO', false],
        [9, '10:00', 'Plantatón: 20 tajibos nuevos', 'Borde del curichi · cada familia planta uno', 'VERDE', false],
        [15, '19:00', 'Encendido del árbol navideño', 'Plaza de ingreso', 'ACTIVIDAD', false],
        [22, '18:00', 'Cena navideña comunitaria', 'Salón de eventos', 'ACTIVIDAD', false],
      ];
      for (const [off, timeLabel, title, place, kind, going, agendaItems] of evs) {
        const e = await prisma.communityEvent.create({ data: { condominiumId: cid, kind, title, place, timeLabel, startsAt: at(off, timeLabel.slice(0, 5)), agendaItems: agendaItems ?? [] } });
        if (going) await prisma.eventAttendance.create({ data: { eventId: e.id, userId: residente.id } });
      }
    }
    // Fase 12: EcoResidente — catálogo de ejemplo, acciones de la casa de demostración y un reto del mes.
    if ((await prisma.ecoAction.count({ where: { condominiumId: cid } })) === 0) {
      await prisma.ecoAction.createMany({ data: ECO_DEFAULT_ACTIONS.map((a, i) => ({ ...a, condominiumId: cid, sortOrder: i })) });
      const act = new Map((await prisma.ecoAction.findMany({ where: { condominiumId: cid } })).map((a) => [a.key, a]));
      const logs: [string, number, number, string?][] = [
        ['reciclables', 6, 0], ['bici', 8, 1], ['standby', 1, 2], ['reciclables', 4.5, 7], ['micro', 12, 8],
        ['fuga', 1, 9, 'Goteaba la llave del lavaplatos'], ['compost', 3, 14], ['led', 6, 15], ['a_pie', 3, 21],
      ];
      for (const [key, quantity, daysAgo, note] of logs) {
        const a = act.get(key)!;
        await prisma.ecoActionLog.create({ data: { condominiumId: cid, unitId: c07.id, userId: residente.id, actionId: a.id, quantity, date: dayLP(-daysAgo), note, ...impact(a, quantity), createdAt: new Date(Date.now() - daysAgo * 86_400_000 - 3_600_000) } });
      }
      const inv = act.get('aire_inverter')!;
      await prisma.ecoActionLog.create({ data: { condominiumId: cid, unitId: c07.id, userId: residente.id, actionId: inv.id, quantity: 1, date: dayLP(-1), note: 'Cambié el aire del dormitorio', status: 'PENDIENTE', ...impact(inv, 1) } });
      await prisma.unit.update({ where: { id: c07.id }, data: { ecoRankingOptIn: true } });
      const m = dayLP(0).slice(0, 7);
      const last = new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 0)).toISOString().slice(0, 10);
      await prisma.ecoChallenge.create({ data: { condominiumId: cid, title: 'Juntemos 200 kg de reciclables este mes', actionId: act.get('reciclables')!.id, target: 200, startDate: `${m}-01`, endDate: last } });
      await prisma.ecoChallenge.create({ data: { condominiumId: cid, title: '50 viajes sostenibles en el mes', category: 'MOVILIDAD', target: 50, startDate: `${m}-01`, endDate: last } });
    }
    // Fase 14 — Mascotas: catálogo de ejemplo, normas y 2 mascotas de la casa de demostración C-07.
    if ((await prisma.petTip.count({ where: { condominiumId: cid } })) === 0) {
      await prisma.petTip.createMany({ data: DEFAULT_TIPS.map((t) => ({ condominiumId: cid, ...t })) });
      await prisma.petServiceItem.createMany({ data: DEFAULT_SERVICES.map((s, i) => ({ condominiumId: cid, ...s, sortOrder: i })) });
      await prisma.vetContact.createMany({ data: DEFAULT_VETS.map((v, i) => ({ condominiumId: cid, ...v, sortOrder: i })) });
      await prisma.condominium.update({
        where: { id: cid },
        data: { petRules: ['Perros siempre con correa en las áreas comunes', 'Levantá lo que deja tu mascota', 'Mascotas no entran a la piscina ni al parque infantil', 'Vacuna antirrábica al día (pedila en portería si hace falta)'] },
      });
      const toby = await prisma.pet.create({
        data: { condominiumId: cid, unitId: c07.id, ownerUserId: residente.id, name: 'Toby', species: 'CANINO', breed: 'Mestizo', sex: 'MACHO', sterilized: true, birthDate: dayLP(-3 * 365), color: 'Caramelo', municipalRegistry: 'SCZ-MAS-0457' },
      });
      const mishi = await prisma.pet.create({
        data: { condominiumId: cid, unitId: c07.id, ownerUserId: residente.id, name: 'Mishi', species: 'FELINO', breed: 'Común europeo', sex: 'HEMBRA', sterilized: false, birthDate: dayLP(-8 * 30), color: 'Gris atigrado' },
      });
      await prisma.petVaccination.createMany({
        data: [
          { condominiumId: cid, petId: toby.id, vaccine: 'Antirrábica', appliedAt: dayLP(-360), nextAt: dayLP(5), vetName: 'Veterinaria de ejemplo 24 h' },
          { condominiumId: cid, petId: toby.id, vaccine: 'Séxtuple', appliedAt: dayLP(-200), nextAt: dayLP(165) },
          { condominiumId: cid, petId: mishi.id, vaccine: 'Triple felina', appliedAt: dayLP(-400), nextAt: dayLP(-35) },
        ],
      });
      const start = lpInstant(dayLP(-2), '08:00');
      const due = doseSchedule(start, 12, 5);
      await prisma.petTreatment.create({
        data: {
          condominiumId: cid,
          petId: toby.id,
          name: 'Antiparasitario',
          dose: '1 comprimido',
          everyHours: 12,
          days: 5,
          startAt: start,
          doses: { createMany: { data: due.map((dueAt) => ({ dueAt, takenAt: dueAt.getTime() < Date.now() - 3 * 3_600_000 ? dueAt : null })) } },
        },
      });
    }
    // Servicios pa’ tu casa (proveedores de ejemplo).
    if ((await prisma.serviceCatalog.count({ where: { condominiumId: cid } })) === 0) {
      const serv: [string, number, string, string, string, string?][] = [
        ['Lavandería con recojo', 3500, 'por bolsa de 5 kg', 'Lavandería Las Palmas', 'box'],
        ['Limpieza de la casa', 12000, 'turno de 4 h', 'Hogar Limpio SC', 'home'],
        ['Jardinería de patio', 9000, 'por visita', 'Verde Oriente', 'leaf'],
        ['Lavado de auto en tu parqueo', 6000, 'por vehículo', 'AutoSpa Urubó', 'car'],
        // Fase 11: electricista y plomero se dividen en tres categorías; las mascotas pasan a su módulo.
        ['Corte de luz o cortocircuito', 0, 'con cotización', 'ElectroSur Servicios', 'serv', 'asistencia_inmediata'],
        ['Fuga de agua', 0, 'con cotización', 'ElectroSur Servicios', 'serv', 'asistencia_inmediata'],
        ['Destape de cañerías', 0, 'con cotización', 'ElectroSur Servicios', 'serv', 'asistencia_inmediata'],
        ['Pintura de ambientes', 0, 'con cotización', 'Remodela SC', 'home', 'mantenimiento_look'],
        ['Cambio de luminarias', 8000, 'por punto de luz', 'ElectroSur Servicios', 'serv', 'mantenimiento_look'],
        ['Grifería y sanitarios', 0, 'con cotización', 'Remodela SC', 'home', 'mantenimiento_look'],
        ['Reparación de muebles', 0, 'con cotización', 'Carpintería Oriente', 'home', 'muebles_equipos'],
        ['Mantenimiento de aire acondicionado', 25000, 'por equipo', 'Frío Cruceño', 'serv', 'muebles_equipos'],
        ['Reparación de electrodomésticos', 0, 'con cotización', 'Técnico a Domicilio SC', 'box', 'muebles_equipos'],
      ];
      for (const [i, [name, priceCents, unitLabel, provider, icon, category = 'hogar']] of serv.entries()) {
        const it = await prisma.serviceCatalog.create({ data: { condominiumId: cid, name, priceCents, unitLabel, provider, icon, category, sortOrder: i } });
        if (icon === 'car') {
          await prisma.serviceRequest.create({ data: { condominiumId: cid, serviceId: it.id, unitId: c07.id, userId: residente.id, date: dayLP(0), time: '16:00', status: 'CONFIRMADO', priceCents } });
        }
      }
    }
  }

  // ---------- Fase 7: Verde Toborochi y Rincón de los velatacuses (prototipo app: SP, INV, S.trees, VIDEOS, QUIZ, RULES) ----------
  if ((await prisma.carbonFactor.count({ where: { condominiumId: cid } })) === 0) {
    const DAYF = 86_400_000;
    const ago = (d: number, h = 17) => new Date(`${new Date(nowMs - 4 * 3_600_000 - d * DAYF).toISOString().slice(0, 10)}T${String(h).padStart(2, '0')}:00:00-04:00`);
    // Factores de captura ilustrativos (kg CO₂/año por árbol adulto), configurables desde el panel.
    const SP: [string, string, string, number, string][] = [
      ['toborochi', 'Toborochi', 'Ceiba speciosa', 22, '#e0559a'],
      ['tajibo', 'Tajibo morado', 'Handroanthus impetiginosus', 18, '#9b59b6'],
      ['tajiboa', 'Tajibo amarillo', 'Handroanthus serratifolius', 18, '#f5c142'],
      ['paquio', 'Paquió', 'Hymenaea courbaril', 28, '#2f8f57'],
      ['ochoo', 'Ochoó', 'Hura crepitans', 32, '#3fa765'],
      ['bibosi', 'Bibosi', 'Ficus sp.', 38, '#1b6b40'],
      ['motacu', 'Motacú', 'Attalea phalerata', 9, '#6aa84f'],
      ['cupesi', 'Cupesí', 'Prosopis sp.', 14, '#8a9a5b'],
    ];
    const sp: Record<string, string> = {};
    for (const [key, name, scientific, kgPerYear, color] of SP)
      sp[key] = (await prisma.carbonFactor.create({ data: { condominiumId: cid, key, name, scientific, kgPerYear, color } })).id;
    const INV: [string, string, number][] = [
      ['Parque central', 'toborochi', 8], ['Parque central', 'bibosi', 4], ['Parque central', 'paquio', 6],
      ['Sendero norte', 'tajibo', 14], ['Sendero norte', 'tajiboa', 10], ['Sendero norte', 'ochoo', 5],
      ['Plaza de ingreso', 'motacu', 12], ['Plaza de ingreso', 'toborochi', 4],
      ['Área de juegos', 'paquio', 3], ['Área de juegos', 'cupesi', 6],
      ['Borde del curichi', 'ochoo', 7], ['Borde del curichi', 'bibosi', 3], ['Borde del curichi', 'tajibo', 9],
      ['Áreas de vías', 'cupesi', 18], ['Áreas de vías', 'motacu', 20],
    ];
    await prisma.tree.createMany({ data: INV.map(([area, k, count]) => ({ condominiumId: cid, speciesId: sp[k], stage: 'ADULTO' as const, area, count })) });
    // Velatacuses de C-07 con consentimiento registrado del adulto responsable.
    const consent = { consentAt: ago(60), consentText: 'Soy el adulto responsable de este velatacú y autorizo que use el Rincón de los velatacuses y Verde Toborochi con mi perfil familiar.' };
    const sofia = await prisma.kidProfile.create({ data: { condominiumId: cid, userId: residente.id, name: 'Sofía', age: 7, ...consent } });
    const mateo = await prisma.kidProfile.create({ data: { condominiumId: cid, userId: residente.id, name: 'Mateo', age: 13, ...consent } });
    // Árboles jóvenes adoptables: [código, especie, área, plantado, alturas [días atrás, m], riego (días atrás), velatacú, bitácora].
    const YOUNG: [string, string, string, string, [number, number][], number, typeof sofia | null, [number, 'REGAR' | 'HOJAS' | 'MEDIR', string, number, number?][]][] = [
      ['A-014', 'tajibo', 'Sendero norte', '2025-10', [[180, 1.1], [120, 1.24], [57, 1.38]], 2, sofia, [[2, 'REGAR', 'Regó con 10 litros', 10], [19, 'HOJAS', 'Puso hojarasca al pie', 15]]],
      ['A-021', 'toborochi', 'Parque central', '2025-11', [[120, 0.9], [57, 1.02]], 1, null, []],
      ['A-033', 'paquio', 'Área de juegos', '2026-02', [[57, 0.7]], 5, null, []],
      ['A-040', 'tajiboa', 'Borde del curichi', '2026-03', [], 3, mateo, [[3, 'MEDIR', 'Midió 0,80 m', 20, 80]]],
      ['A-052', 'ochoo', 'Borde del curichi', '2026-04', [[57, 0.6]], 7, null, []],
      ['A-061', 'cupesi', 'Plaza de ingreso', '2026-05', [[57, 0.5]], 1, null, []],
    ];
    for (const [code, k, area, planted, hs, watered, kid, log] of YOUNG) {
      const t = await prisma.tree.create({ data: { condominiumId: cid, speciesId: sp[k], stage: 'JOVEN', code, area, planted, lastWateredAt: ago(watered) } });
      await prisma.treeCareLog.createMany({
        data: [
          ...hs.map(([d, m]) => ({ treeId: t.id, kind: 'MEDIR' as const, text: 'Medición', heightCm: Math.round(m * 100), inLog: false, at: ago(d, 10) })),
          ...log.map(([d, kind, text, points, heightCm]) => ({ treeId: t.id, userId: residente.id, kind, text, points, heightCm: heightCm ?? null, at: ago(d) })),
        ],
      });
      if (kid) await prisma.treeAdoption.create({ data: { treeId: t.id, userId: residente.id, kidId: kid.id, createdAt: ago(40) } });
    }
    for (const [name, minPoints] of [['Vecino nuevo', 0], ['Amigo del jichi', 200], ['Guardián del toborochi', 300], ['Vecino 10 del Urubó', 450]] as const)
      await prisma.badge.create({ data: { condominiumId: cid, name, minPoints } });
    await prisma.kidsProgress.create({ data: { userId: residente.id, condominiumId: cid, points: 140, badges: ['Vecino nuevo'] } });
    // Contenido educativo de ejemplo.
    const VIDEOS: [string, 'changuito' | 'joven', [string, string][]][] = [
      ['Las normas del condominio en un ratito', 'changuito', [['plaza', '¡Hola, velatacuses! Soy Tobo, el toborochi. Te cuento cómo convivimos en el condominio.'], ['bici', 'En bici y en patineta, despacito: en las calles internas máximo 10 km por hora.'], ['pool', 'A la piscina siempre con un adulto. Ducha antes de entrar, ¡y nada de correr en el borde!'], ['night', 'Después de las 22:00 bajamos el volumen: los vecinos descansan.'], ['trash', 'La basura va en su lugar, separada. ¡El condominio limpio es más lindo, pues!']]],
      ['El jichi y el agua', 'changuito', [['curichi', 'Cuentan los abuelos que el jichi cuida los curichis, los pozos y los ríos.'], ['drop', 'Si desperdiciamos el agua, el jichi se va… y el agua se seca.'], ['tap', 'Cerrá la pila mientras te cepillás los dientes: ahorrás hasta 12 litros.'], ['tree', 'El agua de lluvia riega los árboles del condominio. ¡Ayudá al jichi cuidándolos!']]],
      ['¿Por qué cargamos al 80 %?', 'joven', [['bat', 'La batería de un auto eléctrico es como un vaso: al principio se llena rápido.'], ['curve', 'Pasando el 80 %, el auto baja la potencia para cuidar las celdas; cada punto cuesta más tiempo.'], ['share', 'Cargar al 80 % libera el cargador más pronto pa’ los vecinos.'], ['sun', 'Y si cargás al mediodía, usás la energía del techo solar del condominio.']]],
      ['Convivencia: mascotas, ruido y espacios comunes', 'joven', [['dog', 'Las mascotas pasean con correa y recogemos lo que dejan.'], ['night', 'Música fuerte, solo hasta las 22:00. El respeto también se escucha.'], ['vote', 'Desde los 16 podés participar en la asamblea juvenil y proponer ideas.'], ['plaza', 'Los espacios comunes son de todos: cuidalos como cuidás tu casa.']]],
    ];
    const QUIZ: ['changuito' | 'joven', string, string[], number, string][] = [
      ['changuito', 'Tu pelota cayó a la piscina y no hay ningún adulto. ¿Qué hacés?', ['Me tiro a sacarla rapidito', 'Llamo a un adulto o al guardia', 'La dejo flotando pa’ siempre'], 1, '¡Bien pues! Sin adulto no se entra a la piscina, ni pa’ sacar la pelota.'],
      ['changuito', 'Terminaste tu jugo en el parque. ¿Dónde va la cajita?', ['Al pasto, se hace abono', 'Al basurero de reciclables', 'Al curichi'], 1, 'Las cajitas de jugo van a reciclables. ¡El jichi te lo agradece!'],
      ['changuito', 'Son las 22:30 y querés jugar a la pelota en la cancha.', ['Juego nomás, pero gritando bajito', 'Mejor mañana: es hora de descanso', 'Prendo la música pa’ animarme'], 1, 'Después de las 22:00 el condominio descansa. Mañana la cancha te espera.'],
      ['changuito', 'Ves que tu árbol adoptado tiene las hojas caídas y el suelo seco.', ['Lo riego y aviso a mi guardián adulto', 'Le arranco las hojas feas', 'No es mi problema'], 0, '¡Eso es ser guardián del toborochi! Regar y avisar a tiempo lo salva.'],
      ['changuito', '¿A qué velocidad se anda en bici en las calles del condominio?', ['Lo más rápido posible', 'Máximo 10 km por hora', 'Solo en contramano'], 1, 'Despacito: hay velatacuses, mascotas y vecinos caminando.'],
      ['joven', 'Tu familia tiene que cargar el auto y mañana no viajan lejos. ¿Hasta cuánto conviene?', ['100 %, siempre lleno', '80 %: más rápido y cuida la batería', '20 % y listo'], 1, 'Al 80 % la carga es más rápida, la batería sufre menos y el cargador queda libre pa’ otros.'],
      ['joven', '¿Cuándo produce más energía el techo solar del condominio?', ['A medianoche', 'Entre las 10:00 y las 15:00', 'Solo cuando llueve'], 1, 'Al mediodía el sol cae más directo. Por eso existe el Pack Mediodía Solar.'],
      ['joven', 'Querés hacer una fiesta en el salón. ¿Qué es lo correcto?', ['Reservar por la app y respetar el horario y el aforo', 'Entrar sin reservar si está vacío', 'Reservar a nombre de un vecino sin avisarle'], 0, 'La reserva, el aforo y la garantía son reglas que nos cuidan a todos.'],
      ['joven', '¿Quién decide el presupuesto del condominio?', ['Solo el guardia', 'La asamblea de copropietarios', 'El que más grita'], 1, 'La asamblea vota; cada unidad pesa según su coeficiente. Así funciona la democracia del condominio.'],
      ['joven', 'Un vecino deja la basura fuera de horario y se rompe la bolsa.', ['Le grito desde la ventana', 'Lo reporto por la app con respeto', 'Subo un video burlándome'], 1, 'Reportar con respeto resuelve el problema sin pelear. La convivencia se cuida entre todos.'],
    ];
    const RULES: [string, string][] = [
      ['Piscina con un adulto, siempre', 'pool'], ['Bici y patineta despacito, máximo 10 km/h', 'bici'], ['Después de las 22:00, volumen bajito', 'night'],
      ['La basura, separada y en su lugar', 'trash'], ['Mascotas con correa y recogemos lo que dejan', 'dog'], ['Los árboles se cuidan: no se trepan ni se cortan ramas', 'tree'],
    ];
    await prisma.kidsContent.createMany({
      data: [
        ...VIDEOS.map(([title, audience, scenes], position) => ({ condominiumId: cid, kind: 'VIDEO' as const, audience, title, data: { min: '1 min', scenes }, position })),
        ...QUIZ.map(([audience, title, options, answer, explain], position) => ({ condominiumId: cid, kind: 'QUIZ' as const, audience, title, data: { options, answer, explain }, position })),
        ...RULES.map(([title, scene], position) => ({ condominiumId: cid, kind: 'NORMA' as const, title, data: { scene }, position })),
        // Fase 13: estaciones de «Guardianes del monte» y 2 videos de ejemplo de «La tele del velatacú»
        // (videos de demostración de los proveedores; administración los reemplaza por los suyos).
        ...DEFAULT_PRINCIPLES.map((p, position) => ({ condominiumId: cid, kind: 'PRINCIPIO' as const, title: p.title, data: JSON.parse(JSON.stringify(p.data)) as object, position })),
        { condominiumId: cid, kind: 'CANAL' as const, audience: 'changuito', title: 'Video de ejemplo · reemplazalo desde el panel', data: { provider: 'youtube', videoId: 'M7lc1UVf-VE', duracionSeg: 120 }, position: 0 },
        { condominiumId: cid, kind: 'CANAL' as const, audience: 'joven', title: 'Video de ejemplo · reemplazalo desde el panel', data: { provider: 'vimeo', videoId: '76979871', duracionSeg: 62 }, position: 0 },
      ],
    });
    // Producción solar de los meses completos del año (MWh, prototipo SOLAR) como lecturas agregadas mensuales.
    const SOLAR = [7.6, 6.9, 7.2, 6.6, 6.0, 5.5, 6.1, 7.0, 7.3, 7.9, 7.4];
    const lp = new Date(nowMs - 4 * 3_600_000);
    const [y, mNow] = [lp.getUTCFullYear(), lp.getUTCMonth()];
    for (let m = 0; m < Math.min(mNow, SOLAR.length); m++) {
      const from = Date.UTC(y, m, 1, 4);
      const to = Date.UTC(y, m + 1, 1, 4);
      const minutes = Math.round((to - from) / 60_000);
      await prisma.energyReading.create({
        data: { condominiumId: cid, at: new Date(to - 60_000), intervalMin: minutes, pvW: Math.round((SOLAR[m] * 1e6 * 60) / minutes), loadW: 0, evW: 0, gridW: 0 },
      });
    }
  }

  // ---------- SMART CHARGE ----------
  if (!(await prisma.tariff.findFirst({ where: { condominiumId: cid, active: true } }))) {
    await prisma.tariff.create({
      data: {
        condominiumId: cid,
        name: 'Tarifa general (ejemplo)',
        centsPerKwh: 180, // Bs 1,80/kWh
        solarCentsPerKwh: 150, // Bs 1,50/kWh de 10 a 15 h
        solarStartHour: 10,
        solarEndHour: 15,
      },
    });
  }
  // Packs del prototipo de la app (PACKS): precio, descripción y color.
  const packs = [
    { name: 'Pack Moto', description: 'Pa’ la moto de todos los días, rinde como un mes', energyWh: 20_000, priceCents: 3_000, vehicleKind: 'MOTO' as const, color: '#cf3d84' },
    { name: 'Pack Auto', description: 'Unas cuatro cargas completas de auto mediano', energyWh: 100_000, priceCents: 16_000, color: '#1d5bc9' },
    { name: 'Pack Mediodía Solar', description: 'Cargá de 10:00 a 15:00, cuando el techo solar produce más', energyWh: 150_000, priceCents: 21_000, validStartHour: 10, validEndHour: 15, color: '#b88300' },
    { name: 'Pack Familia', description: 'Auto y moto de la casa, todo el trimestre', energyWh: 300_000, priceCents: 39_000, color: '#18764a' },
  ];
  for (const p of packs) {
    const exists = await prisma.energyPack.findFirst({ where: { condominiumId: cid, name: p.name } });
    if (exists) await prisma.energyPack.update({ where: { id: exists.id }, data: { description: p.description, color: p.color } });
    else await prisma.energyPack.create({ data: { ...p, condominiumId: cid } });
  }

  // Vehículos de la casa C-07 (S.veh del prototipo de la app).
  for (const v of [
    { kind: 'AUTO' as const, name: 'BYD Dolphin', plate: '3487KTR', batteryKwh: 45, maxKw: 7 },
    { kind: 'MOTO' as const, name: 'Moto eléctrica urbana', plate: 'MOT-218', batteryKwh: 3.6, maxKw: 1.5 },
  ]) {
    await prisma.vehicle.upsert({
      where: { unitId_plate: { unitId: c07.id, plate: v.plate } },
      create: { ...v, unitId: c07.id, condominiumId: cid },
      update: {},
    });
  }

  // ---------- Movilidad eléctrica: los 6 cargadores del prototipo (o.ch) ----------
  const c21 = await prisma.unit.findUniqueOrThrow({ where: { condominiumId_code: { condominiumId: cid, code: 'C-21' } } });
  const chargers = [
    // EV-01 conserva el identificador OCPP del simulador (2 conectores).
    { name: 'EV-01', chargePointId: 'TOBOROCHI-CP01', kw: 7, ownerUnitId: null as string | null, connectors: 2, spot: 'Parqueo común · fila A' },
    { name: 'EV-02', chargePointId: 'TOBOROCHI-EV02', kw: 7, ownerUnitId: null, connectors: 1, spot: 'Parqueo común · fila A' },
    { name: 'EV-03', chargePointId: 'TOBOROCHI-EV03', kw: 7, ownerUnitId: null, connectors: 1, spot: 'Parqueo común · fila A' },
    { name: 'EV-04', chargePointId: 'TOBOROCHI-EV04', kw: 22, ownerUnitId: null, connectors: 1, spot: 'Parqueo común · AC 22 kW' },
    { name: 'EV-05', chargePointId: 'TOBOROCHI-EV05', kw: 7, ownerUnitId: c07.id, connectors: 1, spot: 'Garaje C-07' },
    { name: 'EV-06', chargePointId: 'TOBOROCHI-EV06', kw: 7, ownerUnitId: c21.id, connectors: 1, spot: 'Garaje C-21' },
  ];
  const chargerIds: string[] = [];
  for (const ch of chargers) {
    const data = {
      name: ch.name,
      location: ch.spot,
      maxPowerKw: ch.kw * ch.connectors,
      vendor: 'Huawei',
      model: `FusionCharge AC ${ch.kw} kW`,
      ownerUnitId: ch.ownerUnitId,
    };
    const exists = await prisma.charger.findUnique({ where: { chargePointId: ch.chargePointId } });
    const connectorData = Array.from({ length: ch.connectors }, (_, i) => ({
      connectorNumber: i + 1,
      type: 'TYPE2' as const,
      maxPowerKw: ch.kw,
      parkingSpot: ch.connectors > 1 ? `${ch.name}-${i + 1}` : ch.name,
    }));
    const saved = exists
      ? await prisma.charger.update({ where: { id: exists.id }, data })
      : await prisma.charger.create({
          data: {
            ...data,
            chargePointId: ch.chargePointId,
            condominiumId: cid,
            connectors: { create: connectorData },
          },
        });
    if (exists) {
      for (const connector of connectorData) {
        await prisma.connector.upsert({
          where: { chargerId_connectorNumber: { chargerId: saved.id, connectorNumber: connector.connectorNumber } },
          create: { chargerId: saved.id, ...connector },
          update: { type: connector.type, maxPowerKw: connector.maxPowerKw, parkingSpot: connector.parkingSpot },
        });
      }
    }
    chargerIds.push(saved.id);
  }
  await prisma.wallet.upsert({ where: { unitId: c07.id }, create: { unitId: c07.id, condominiumId: cid }, update: {} });
  await prisma.chargingPolicy.upsert({ where: { condominiumId: cid }, create: { condominiumId: cid, evMaxKw: 40, allocation: 'PRIORITY' }, update: {} });

  // ---------- Infraestructura y mantenimiento: activos y órdenes (prototipo `A` y `orders`) ----------
  {
    let s2 = 20261215;
    const rnd2 = () => ((s2 = (s2 * 16807) % 2147483647) - 1) / 2147483646;
    const DAY = 86_400_000;
    const today = new Date(`${new Date(Date.now() - 4 * 3_600_000).toISOString().slice(0, 10)}T12:00:00-04:00`).getTime();
    const A: [string, string, number, string | null][] = [
      ['Bomba de agua principal', 'Agua', 90, null],
      ['Tanque elevado 40 m³', 'Agua', 180, null],
      ['Sistema hidroneumático', 'Agua', 90, null],
      ['Iluminación de vías y áreas comunes', 'Electricidad', 120, null],
      ['Generador diésel de respaldo', 'Electricidad', 60, null],
      ['Equipo de filtrado de piscina', 'Piscina', 30, null],
      ['Sistema de riego por goteo', 'Áreas verdes', 60, null],
      ['Cámaras CCTV de portería', 'Seguridad', 120, null],
      ['Barrera vehicular de acceso', 'Seguridad', 90, null],
      ['Planta FV 60 kWp', 'Energía', 180, null],
      ['Inversor Huawei SUN2000', 'Energía', 180, null],
      ['BESS Huawei LUNA2000 · 100 kWh', 'Energía', 180, null],
      ['Smart Power Sensor', 'Energía', 365, null],
      ...chargers.map((c, i) => [`Cargador FusionCharge ${c.name}`, 'Movilidad', 180, chargerIds[i]] as [string, string, number, string]),
    ];
    const assets = [];
    for (const [i, [name, category, periodDays, chargerId]] of A.entries()) {
      const lastDays = 10 + Math.floor(rnd2() * (periodDays + 25));
      const warranty = rnd2() < 0.4;
      const code = `A-${String(i + 1).padStart(2, '0')}`;
      const existing = await prisma.asset.findUnique({ where: { condominiumId_code: { condominiumId: cid, code } } });
      assets.push(
        existing ?? await prisma.asset.create({
          data: {
            condominiumId: cid,
            code,
            name,
            category,
            location: chargerId
              ? chargers.find((charger, chargerIndex) => chargerIds[chargerIndex] === chargerId)?.spot ?? 'Estacionamiento de visitas'
              : category === 'Agua'
                ? 'Sala de bombas y tanque elevado'
                : category === 'Piscina'
                  ? 'Piscina y sala de máquinas'
                  : category === 'Seguridad'
                    ? 'Portería y accesos'
                    : category === 'Movilidad'
                      ? 'Estacionamiento de visitas'
                      : 'Áreas comunes del condominio',
            periodDays,
            lastServiceAt: new Date(today - lastDays * DAY),
            warrantyUntil: new Date(today + (warranty ? 1 : -1) * (90 + Math.floor(rnd2() * 300)) * DAY),
            chargerId,
            status: 'OPERATIONAL',
          },
        }),
      );
    }
    const providers = ['Mantenimiento Integral SRL', 'Hidrotec Oriente', 'ElectroSur Servicios', 'ARQPLAN SOLAR O&M'];
    const orders = [
      ['Revisión de presión del hidroneumático', 'PREVENTIVE', 'MEDIUM', 'OPEN', 2],
      ['Cambio de luminarias LED en vía 2', 'CORRECTIVE', 'MEDIUM', 'IN_PROGRESS', 3],
      ['Limpieza de filtros de piscina', 'PREVENTIVE', 'LOW', 'OPEN', 5],
    ] as const;
    const lastTicket = await prisma.maintenanceTicket.aggregate({ where: { condominiumId: cid }, _max: { number: true } });
    let nextNumber = Math.max(1000, lastTicket._max.number ?? 0) + 1;
    for (const [i, [title, kind, priority, status, ai]] of orders.entries()) {
      const created = new Date(today - (i + 1) * DAY);
      const assetId = assets[ai].id;
      const existing = await prisma.maintenanceTicket.findFirst({ where: { condominiumId: cid, title, assetId } });
      if (existing) continue;
      await prisma.maintenanceTicket.create({
        data: {
          condominiumId: cid,
          number: nextNumber++,
          title,
          description: title,
          kind,
          priority,
          status,
          provider: providers[Math.floor(rnd2() * providers.length)],
          assetId,
          reportedById: admin.id,
          createdAt: created,
        },
      });
    }
  }

  // Los cargadores registrados desde la API también deben aparecer en el inventario, incluso
  // cuando el seed se ejecuta sobre una base que ya tenía activos.
  for (const chargerId of chargerIds) {
    const charger = await prisma.charger.findUniqueOrThrow({ where: { id: chargerId } });
    await prisma.asset.upsert({
      where: { chargerId },
      create: {
        condominiumId: cid,
        code: `EV-${charger.id}`,
        name: `Cargador FusionCharge ${charger.name}`,
        category: 'Movilidad',
        location: charger.location ?? 'Estacionamiento de visitas',
        periodDays: 180,
        chargerId,
        status: 'OPERATIONAL',
      },
      update: {
        name: `Cargador FusionCharge ${charger.name}`,
        category: 'Movilidad',
        location: charger.location ?? 'Estacionamiento de visitas',
        periodDays: 180,
      },
    });
  }

  // ---------- EMS de Toborochi (prototipo: ems de T1) e integración de equipos (V.energia) ----------
  const ENERGY_ASSETS = [
    ['Inversor Huawei SUN2000', 'Modbus TCP vía SmartLogger / API Northbound FusionSolar'],
    ['BESS Huawei LUNA2000', 'Modbus TCP (a través del inversor)'],
    ['Smart Power Sensor', 'Modbus RTU al inversor'],
    ['Cargadores FusionCharge', 'OCPP 1.6J sobre WebSocket'],
    ['Medidores por sector', 'Modbus RTU → gateway MQTT'],
  ] as const;
  const seedEnergy = async (condominiumId: string, e: { pvKwp: number; bessKwh: number; bessKw: number; gridKw: number; baseKw: number; mode: 'SOLAR' | 'PEAK_SAVING'; reservePct: number }) => {
    await prisma.energySite.upsert({ where: { condominiumId }, create: { condominiumId, ...e, gridCentsPerKwh: 80, emissionFactor: 0.45 }, update: {} });
    if (await prisma.energyAsset.count({ where: { condominiumId } })) return;
    await prisma.energyAsset.createMany({ data: ENERGY_ASSETS.map(([name, protocol], sortOrder) => ({ condominiumId, name, protocol, sortOrder })) });
  };
  await seedEnergy(cid, { pvKwp: 60, bessKwh: 100, bessKw: 50, gridKw: 80, baseKw: 38, mode: 'SOLAR', reservePct: 30 });

  // ---------- Torre Cupesí y Urbanización Motacú (DEF T2 y T3 del prototipo admin) ----------
  // Misma organización: el perfil corporativo los compara en Indicadores y los administra en Plataforma.
  const OTHER_MODULES = ['COMMUNITY', 'PAY', 'ACCESS', 'FACILITY', 'ANALYTICS', 'PETS'] as const;
  const seedTenant = async (o: {
    name: string;
    loc: string;
    domain: string;
    utype: 'Depto.' | 'Lote';
    nUnits: number;
    budget: number;
    full: boolean;
    seed: number;
    energy?: Parameters<typeof seedEnergy>[1];
    chargers?: number;
    evMaxKw?: number;
  }) => {
    let sx = o.seed;
    const r = () => ((sx = (sx * 16807) % 2147483647) - 1) / 2147483646;
    const pk = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
    let c = await prisma.condominium.findFirst({ where: { name: o.name } });
    if (!c) {
      const keys: ModuleKey[] = ['CORE', ...OTHER_MODULES, ...(o.full ? (['SMART_CHARGE', 'SMART_ENERGY'] as const) : [])];
      c = await prisma.condominium.create({
        data: {
          organizationId: org.id,
          name: o.name,
          address: o.loc,
          monthlyBudgetCents: o.budget * 100,
          dueDay: 10,
          lateFeePercent: 0,
          graceDays: 5,
          modules: { create: keys.map((key) => ({ key, enabled: true })) },
        },
      });
    }
    const tid = c.id;
    const units = Array.from({ length: o.nUnits }, (_, i) => {
      const code = o.utype === 'Depto.' ? `D-${Math.floor(i / 4) + 1}0${(i % 4) + 1}` : `L-${String(i + 1).padStart(2, '0')}`;
      const areaM2 = o.utype === 'Depto.' ? 75 + Math.round(r() * 85) : 360 + Math.round(r() * 240);
      return { code, areaM2, owner: `${pk(FIRST)} ${pk(LAST)} ${pk(LAST)}`, floor: o.utype === 'Depto.' ? String(Math.floor(i / 4) + 1) : null };
    });
    const total = units.reduce((a, u) => a + u.areaM2, 0);
    const ids = new Map<string, string>();
    for (const u of units) {
      const row = await prisma.unit.upsert({
        where: { condominiumId_code: { condominiumId: tid, code: u.code } },
        create: { condominiumId: tid, code: u.code, floor: u.floor, areaM2: u.areaM2, coefficient: Number((u.areaM2 / total).toFixed(6)), parkingSpots: [] },
        update: {},
      });
      ids.set(u.code, row.id);
      const owner = await user(`propietario.${u.code.toLowerCase().replace('-', '')}@${o.domain}`, u.owner);
      await prisma.unitResident.upsert({ where: { unitId_userId: { unitId: row.id, userId: owner.id } }, create: { unitId: row.id, userId: owner.id, type: 'OWNER', isPrimary: true }, update: {} });
      await prisma.membership.upsert({
        where: { userId_condominiumId_role: { userId: owner.id, condominiumId: tid, role: 'RESIDENTE' } },
        create: { userId: owner.id, condominiumId: tid, role: 'RESIDENTE' },
        update: {},
      });
    }
    const share = new Map(prorate(o.budget * 100, units.map((u) => ({ id: u.code, coefficient: Number((u.areaM2 / total).toFixed(6)) }))).map((x) => [x.unitId, x.amountCents]));
    for (const [p, payRate, confirmRate] of [
      [period(-2), 0.88, 1],
      [period(-1), 0.64, 0.7],
    ] as const) {
      const [y, m] = p.split('-').map(Number);
      for (const u of units) {
        const unitId = ids.get(u.code)!;
        const amount = share.get(u.code)!;
        const paidDay = 8 + Math.floor(r() * 18);
        const pays = r() < payRate;
        const method = pk(METHODS);
        const confirmed = r() < confirmRate || method === 'CARD';
        if (await prisma.charge.findFirst({ where: { unitId, type: 'EXPENSA', period: p } })) continue;
        const charge = await prisma.charge.create({
          data: {
            condominiumId: tid,
            unitId,
            type: 'EXPENSA',
            period: p,
            description: `Expensa ordinaria ${perLabel(p)}`,
            amountCents: amount,
            dueDate: new Date(Date.UTC(y, m - 1, 10, 27, 59)),
            createdAt: new Date(`${p}-05T12:00:00-04:00`),
            paidCents: pays && confirmed ? amount : 0,
            status: pays && confirmed ? 'PAID' : 'PENDING',
          },
        });
        if (!pays) continue;
        const paidAt = new Date(`${p}-${String(paidDay).padStart(2, '0')}T${String(9 + (paidDay % 9)).padStart(2, '0')}:30:00-04:00`);
        await prisma.payment.create({
          data: {
            condominiumId: tid,
            unitId,
            amountCents: amount,
            method,
            status: confirmed ? 'CONFIRMED' : 'PENDING',
            reference: `Pago expensa ${perLabel(p)}`,
            paidAt,
            confirmedAt: confirmed ? paidAt : null,
            confirmedById: confirmed ? contador.id : null,
            createdById: admin.id,
            ...(confirmed ? { allocations: { create: { chargeId: charge.id, amountCents: amount } } } : {}),
          },
        });
      }
    }
    // Cargadores (sin simulador: quedan fuera de línea hasta que se conecten al gateway).
    const chIds: [string, string][] = [];
    for (let i = 1; i <= (o.chargers ?? 0); i++) {
      const name = `EV-0${i}`;
      const chargePointId = `${o.domain.split('.')[0].toUpperCase()}-EV0${i}`;
      const ex = await prisma.charger.findUnique({ where: { chargePointId } });
      const ch =
        ex ??
        (await prisma.charger.create({
          data: {
            condominiumId: tid,
            chargePointId,
            name,
            location: 'Estacionamiento de visitas',
            maxPowerKw: 7,
            vendor: 'Huawei',
            model: 'FusionCharge AC 7 kW',
            connectors: { create: [{ connectorNumber: 1, type: 'TYPE2', maxPowerKw: 7, parkingSpot: name }] },
          },
        }));
      chIds.push([ch.id, name]);
    }
    if (o.chargers) {
      await prisma.chargingPolicy.upsert({ where: { condominiumId: tid }, create: { condominiumId: tid, evMaxKw: o.evMaxKw ?? 0, allocation: 'EQUAL' }, update: {} });
      if (!(await prisma.tariff.findFirst({ where: { condominiumId: tid, active: true } }))) {
        await prisma.tariff.create({ data: { condominiumId: tid, name: 'Tarifa general (ejemplo)', centsPerKwh: 180, solarCentsPerKwh: 150, solarStartHour: 10, solarEndHour: 15 } });
      }
    }
    if (o.energy) await seedEnergy(tid, o.energy);
    // Activos (lista `A` del prototipo, con ascensores en torres y equipos de energía si hay FV).
    if (!(await prisma.asset.count({ where: { condominiumId: tid } }))) {
      const DAY = 86_400_000;
      const today = Date.now();
      const list: [string, string, number, string | null][] = [
        ['Bomba de agua principal', 'Agua', 90, null],
        ['Tanque elevado 40 m³', 'Agua', 180, null],
        ['Sistema hidroneumático', 'Agua', 90, null],
        ['Iluminación de vías y áreas comunes', 'Electricidad', 120, null],
        ['Generador diésel de respaldo', 'Electricidad', 60, null],
        ['Equipo de filtrado de piscina', 'Piscina', 30, null],
        ['Sistema de riego por goteo', 'Áreas verdes', 60, null],
        ['Cámaras CCTV de portería', 'Seguridad', 120, null],
        ['Barrera vehicular de acceso', 'Seguridad', 90, null],
        ...(o.utype === 'Depto.' ? ([['Ascensor 1', 'Transporte vertical', 30, null], ['Ascensor 2', 'Transporte vertical', 30, null]] as [string, string, number, null][]) : []),
        ...(o.energy
          ? ([
              [`Planta FV ${o.energy.pvKwp} kWp`, 'Energía', 180, null],
              ['Inversor Huawei SUN2000', 'Energía', 180, null],
              [`BESS Huawei LUNA2000 · ${o.energy.bessKwh} kWh`, 'Energía', 180, null],
              ['Smart Power Sensor', 'Energía', 365, null],
            ] as [string, string, number, null][])
          : []),
        ...chIds.map(([id, name]) => [`Cargador FusionCharge ${name}`, 'Movilidad', 180, id] as [string, string, number, string]),
      ];
      for (const [i, [name, category, periodDays, chargerId]] of list.entries()) {
        const lastDays = 10 + Math.floor(r() * (periodDays + 25));
        await prisma.asset.create({
          data: {
            condominiumId: tid,
            code: `A-${String(i + 1).padStart(2, '0')}`,
            name,
            category,
            periodDays,
            lastServiceAt: new Date(today - lastDays * DAY),
            warrantyUntil: new Date(today + (r() < 0.4 ? 1 : -1) * (90 + Math.floor(r() * 300)) * DAY),
            chargerId,
          },
        });
      }
    }
    return c;
  };
  await seedTenant({
    name: 'Torre Cupesí',
    loc: 'Equipetrol Norte, Santa Cruz de la Sierra',
    domain: 'cupesi.bo',
    utype: 'Depto.',
    nUnits: 48,
    budget: 82_000,
    full: true,
    seed: 20261202,
    energy: { pvKwp: 40, bessKwh: 60, bessKw: 30, gridKw: 110, baseKw: 62, mode: 'PEAK_SAVING', reservePct: 35 },
    chargers: 4,
    evMaxKw: 28,
  });
  const motacu = await seedTenant({
    name: 'Urbanización Motacú',
    loc: 'Zona norte, km 9',
    domain: 'motacu.bo',
    utype: 'Lote',
    nUnits: 30,
    budget: 26_000,
    full: false,
    seed: 20261203,
  });
  // La administración local de demostración también opera Motacú (sin SMART CHARGE: prueba de multi-tenencia).
  await prisma.membership.upsert({
    where: { userId_condominiumId_role: { userId: admin.id, condominiumId: motacu.id, role: 'ADMINISTRADOR' } },
    create: { userId: admin.id, condominiumId: motacu.id, role: 'ADMINISTRADOR' },
    update: {},
  });

  for (const c of await prisma.condominium.findMany({ select: { id: true } })) await seedFase9(c.id);
  console.log('Datos de demostración listos. Contraseña de todos los usuarios:', PASSWORD);
}

/** Fase 9: lista de paquetería y contactos de emergencia (teléfonos de ejemplo, editables en el panel). */
async function seedFase9(cid: string) {
  if ((await prisma.parcelOption.count({ where: { condominiumId: cid } })) === 0) {
    const desc = ['Sobre o documento', 'Caja pequeña', 'Caja mediana', 'Caja grande', 'Bolsa', 'Comida o delivery', 'Medicamentos', 'Frágil', 'Otro'];
    const emp = ['DHL', 'PedidosYa', 'Yaigo', 'Correos de Bolivia', 'Encomienda de flota', 'Particular', 'Otra'];
    await prisma.parcelOption.createMany({
      data: [
        ...desc.map((label, i) => ({ condominiumId: cid, kind: 'DESCRIPCION' as const, label, sortOrder: i, freeText: label === 'Otro' })),
        ...emp.map((label, i) => ({ condominiumId: cid, kind: 'EMPRESA' as const, label, sortOrder: i, freeText: label === 'Otra' })),
      ],
    });
  }
  if ((await prisma.emergencyContact.count({ where: { condominiumId: cid, kind: 'ADMINISTRACION' } })) === 0) {
    await prisma.emergencyContact.create({ data: { condominiumId: cid, kind: 'ADMINISTRACION', label: 'Administración', phone: '+591 3 3400001', sortOrder: 0 } });
  }
  if ((await prisma.emergencyContact.count({ where: { condominiumId: cid, kind: { not: 'ADMINISTRACION' } } })) === 0) {
    await prisma.emergencyContact.createMany({
      data: [
        { condominiumId: cid, kind: 'BOMBEROS', label: 'Bomberos', phone: '119', sortOrder: 1 },
        { condominiumId: cid, kind: 'POLICIA', label: 'Policía', phone: '110', sortOrder: 2 },
        { condominiumId: cid, kind: 'AMBULANCIA', label: 'Ambulancia', phone: '118', sortOrder: 3 },
      ],
    });
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
