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
    { name: 'Piscina', maxPerSlot: 6, priceCents: 0, depositCents: 0, slots: ['08:00–12:00', '12:00–16:00', '16:00–20:00'], rules: 'Cupo de 6 reservas por turno; menores con adulto.' },
    { name: 'Churrasquera', maxPerSlot: 1, priceCents: 15_000, depositCents: 20_000, slots: ['11:00–16:00', '18:00–23:00'], rules: 'Garantía devuelta tras inspección; ruido hasta 23:00.' },
    { name: 'Salón de eventos', maxPerSlot: 1, priceCents: 45_000, depositCents: 50_000, slots: ['10:00–15:00', '18:00–00:00'], rules: 'Máximo 60 personas; limpieza incluida.', capacity: 60 },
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

  // Publicaciones del carrusel
  if ((await prisma.announcement.count({ where: { condominiumId: cid } })) === 0) {
    await prisma.announcement.createMany({
      data: [
        { condominiumId: cid, type: 'PAGO', title: 'Expensas de este mes', body: 'Emisión el día 5, vencimiento el 10. Pagá desde la app con QR o comprobante.', ctaLabel: 'Pagar', ctaAction: 'pay', sortOrder: 1 },
        { condominiumId: cid, type: 'OBRA', title: 'Ampliación del techo solar', body: 'Instalación de nuevos paneles sobre el estacionamiento techado.', progress: 45, ctaLabel: 'Ver avance', ctaAction: 'detail', sortOrder: 2 },
        { condominiumId: cid, type: 'ALQUILER', title: 'Salón de eventos disponible', body: 'Reservalo para tu cumpleaños o reunión familiar.', ctaLabel: 'Ver fechas', ctaAction: 'reserve', sortOrder: 3 },
        { condominiumId: cid, type: 'EVENTO', title: 'Plantatón Verde Toborochi', body: 'Sábado 9:00 en el área verde norte. ¡Traé a los changos!', ctaLabel: 'Confirmo', ctaAction: 'interest', sortOrder: 4 },
      ],
    });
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
  const packs = [
    { name: 'Pack Moto', description: '20 kWh para motos eléctricas', energyWh: 20_000, priceCents: 3_000, vehicleKind: 'MOTO' as const },
    { name: 'Pack Auto', description: '100 kWh para autos', energyWh: 100_000, priceCents: 16_000 },
    { name: 'Pack Mediodía Solar', description: '150 kWh utilizables de 10 a 15 h', energyWh: 150_000, priceCents: 21_000, validStartHour: 10, validEndHour: 15 },
    { name: 'Pack Familia', description: '300 kWh para toda la familia', energyWh: 300_000, priceCents: 39_000 },
  ];
  for (const p of packs) {
    const exists = await prisma.energyPack.findFirst({ where: { condominiumId: cid, name: p.name } });
    if (!exists) await prisma.energyPack.create({ data: { ...p, condominiumId: cid } });
  }

  // ---------- Movilidad eléctrica: los 6 cargadores del prototipo (o.ch) ----------
  const c21 = await prisma.unit.findUniqueOrThrow({ where: { condominiumId_code: { condominiumId: cid, code: 'C-21' } } });
  const chargers = [
    // EV-01 conserva el identificador OCPP del simulador (2 conectores).
    { name: 'EV-01', chargePointId: 'TOBOROCHI-CP01', kw: 7, ownerUnitId: null as string | null, connectors: 2, spot: 'Estacionamiento de visitas' },
    { name: 'EV-02', chargePointId: 'TOBOROCHI-EV02', kw: 7, ownerUnitId: null, connectors: 1, spot: 'Estacionamiento de visitas' },
    { name: 'EV-03', chargePointId: 'TOBOROCHI-EV03', kw: 7, ownerUnitId: null, connectors: 1, spot: 'Estacionamiento de visitas' },
    { name: 'EV-04', chargePointId: 'TOBOROCHI-EV04', kw: 22, ownerUnitId: null, connectors: 1, spot: 'Acceso principal' },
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
  const OTHER_MODULES = ['COMMUNITY', 'PAY', 'ACCESS', 'FACILITY', 'ANALYTICS'] as const;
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

  console.log('Datos de demostración listos. Contraseña de todos los usuarios:', PASSWORD);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
