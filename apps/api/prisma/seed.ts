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
 */
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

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
        address: 'Urubó, Santa Cruz de la Sierra',
        monthlyBudgetCents: 4_800_000, // Bs 48.000 / mes (ejemplo)
        dueDay: 10,
        lateFeePercent: 0, // definir según reglamento interno
        graceDays: 5,
        modules: {
          create: [
            { key: 'CORE', enabled: true },
            { key: 'SMART_CHARGE', enabled: true },
            { key: 'SMART_ENERGY', enabled: true },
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

  // 24 casas, coeficientes iguales
  const codes = ['A', 'B', 'C'].flatMap((b) => Array.from({ length: 8 }, (_, i) => `${b}-${String(i + 1).padStart(2, '0')}`));
  for (const code of codes) {
    await prisma.unit.upsert({
      where: { condominiumId_code: { condominiumId: cid, code } },
      create: {
        condominiumId: cid,
        code,
        block: `Manzano ${code[0]}`,
        areaM2: 220,
        coefficient: (1 / codes.length).toFixed(6),
        parkingSpots: [`P-${code}`],
      },
      update: {},
    });
  }
  const c07 = await prisma.unit.findUniqueOrThrow({ where: { condominiumId_code: { condominiumId: cid, code: 'C-07' } } });
  const a03 = await prisma.unit.findUniqueOrThrow({ where: { condominiumId_code: { condominiumId: cid, code: 'A-03' } } });
  await prisma.unitResident.upsert({
    where: { unitId_userId: { unitId: c07.id, userId: residente.id } },
    create: { unitId: c07.id, userId: residente.id, type: 'OWNER', isPrimary: true, rfidTag: 'RFID-C07-0001' },
    update: {},
  });
  await prisma.unitResident.upsert({
    where: { unitId_userId: { unitId: a03.id, userId: vecino.id } },
    create: { unitId: a03.id, userId: vecino.id, type: 'TENANT', isPrimary: true },
    update: {},
  });

  // Expensas del mes anterior (pagada) y del mes actual (pendiente) para C-07
  const prev = period(-1);
  const curr = period(0);
  const amount = Math.round(4_800_000 / codes.length);
  for (const [p, paid] of [
    [prev, true],
    [curr, false],
  ] as const) {
    const existing = await prisma.charge.findFirst({ where: { unitId: c07.id, type: 'EXPENSA', period: p } });
    if (existing) continue;
    const [y, m] = p.split('-').map(Number);
    const charge = await prisma.charge.create({
      data: {
        condominiumId: cid,
        unitId: c07.id,
        type: 'EXPENSA',
        period: p,
        description: `Expensa ${p}`,
        amountCents: amount,
        dueDate: new Date(Date.UTC(y, m - 1, 10, 23, 59)),
        paidCents: paid ? amount : 0,
        status: paid ? 'PAID' : 'PENDING',
      },
    });
    if (paid) {
      await prisma.payment.create({
        data: {
          condominiumId: cid,
          unitId: c07.id,
          amountCents: amount,
          method: 'TRANSFER',
          status: 'CONFIRMED',
          reference: `TRF-${p}`,
          confirmedAt: new Date(),
          confirmedById: contador.id,
          createdById: residente.id,
          allocations: { create: { chargeId: charge.id, amountCents: amount } },
        },
      });
    }
  }

  // Áreas comunes
  const areas = [
    { name: 'Salón de eventos', description: 'Capacidad 80 personas, cocina equipada.', capacity: 80, priceCents: 50000, requiresApproval: true, openTime: '09:00', closeTime: '23:59' },
    { name: 'Churrasquera 1', description: 'Junto a la piscina.', capacity: 20, priceCents: 10000, requiresApproval: false, openTime: '10:00', closeTime: '22:00' },
    { name: 'Cancha de pádel', description: 'Turnos de 1 hora.', capacity: 4, priceCents: 0, requiresApproval: false, openTime: '07:00', closeTime: '22:00' },
  ];
  for (const a of areas) {
    const exists = await prisma.commonArea.findFirst({ where: { condominiumId: cid, name: a.name } });
    if (!exists) await prisma.commonArea.create({ data: { ...a, condominiumId: cid, photos: [] } });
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

  const chargers = [
    {
      name: 'Electrolinera Norte',
      chargePointId: 'TOBOROCHI-CP01',
      location: 'Estacionamiento de visitas',
      maxPowerKw: 14.8,
      vendor: 'Huawei',
      model: 'FusionCharge AC (ejemplo)',
      connectors: [
        { connectorNumber: 1, type: 'TYPE2' as const, maxPowerKw: 7.4, parkingSpot: 'EV-1' },
        { connectorNumber: 2, type: 'TYPE2' as const, maxPowerKw: 7.4, parkingSpot: 'EV-2' },
      ],
    },
    {
      name: 'Carga rápida DC',
      chargePointId: 'TOBOROCHI-CP02',
      location: 'Acceso principal',
      maxPowerKw: 30,
      vendor: 'Huawei',
      model: 'FusionCharge DC (ejemplo)',
      connectors: [
        { connectorNumber: 1, type: 'CCS2' as const, maxPowerKw: 30, parkingSpot: 'EV-3' },
        { connectorNumber: 2, type: 'GBT_DC' as const, maxPowerKw: 30, parkingSpot: 'EV-3' },
      ],
    },
  ];
  for (const ch of chargers) {
    const exists = await prisma.charger.findUnique({ where: { chargePointId: ch.chargePointId } });
    if (!exists) {
      await prisma.charger.create({
        data: { ...ch, condominiumId: cid, connectors: { create: ch.connectors } },
      });
    }
  }
  await prisma.wallet.upsert({ where: { unitId: c07.id }, create: { unitId: c07.id, condominiumId: cid }, update: {} });

  // ---------- Segundo condominio (sin SMART CHARGE) para probar multi-tenencia ----------
  let torre = await prisma.condominium.findFirst({ where: { name: 'Edificio Demo Equipetrol' } });
  if (!torre) {
    torre = await prisma.condominium.create({
      data: {
        organizationId: org.id,
        name: 'Edificio Demo Equipetrol',
        address: 'Equipetrol, Santa Cruz de la Sierra',
        monthlyBudgetCents: 6_600_000,
        modules: { create: [{ key: 'CORE', enabled: true }] },
      },
    });
    const floors = Array.from({ length: 11 }, (_, f) => f + 1);
    const deps = floors.flatMap((f) => Array.from({ length: 6 }, (_, d) => `${f}${String(d + 1).padStart(2, '0')}`));
    await prisma.unit.createMany({
      data: deps.map((code) => ({
        condominiumId: torre!.id,
        code,
        floor: code.slice(0, -2),
        coefficient: (1 / deps.length).toFixed(6),
        parkingSpots: [],
      })),
    });
  }
  await prisma.membership.upsert({
    where: { userId_condominiumId_role: { userId: admin.id, condominiumId: torre.id, role: 'ADMINISTRADOR' } },
    create: { userId: admin.id, condominiumId: torre.id, role: 'ADMINISTRADOR' },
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
