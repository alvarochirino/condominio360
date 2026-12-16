/**
 * Entorno "produccion": crea el superadministrador y el primer condominio (sin datos de demostración).
 * Se ejecuta una sola vez dentro del servicio api (railway ssh --service api):
 *
 *   npm run db:bootstrap -- --email admin@midominio.bo --name "Nombre Apellido" \
 *     --org "Mi Administradora" --condo "Condominio X" --address "Calle 1, Santa Cruz" \
 *     [--city "Santa Cruz de la Sierra"] [--modules CORE,COMMUNITY,PAY,ACCESS,FACILITY,ANALYTICS]
 *
 * La contraseña se lee de BOOTSTRAP_PASSWORD (no se pasa por argumento para que no quede en el historial):
 *   BOOTSTRAP_PASSWORD='...' npm run db:bootstrap -- ...
 * SMART_CHARGE y SMART_ENERGY se activan después desde Plataforma, cuando exista la infraestructura.
 */
import { parseArgs } from 'node:util';
import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const MODULES = ['CORE', 'COMMUNITY', 'PAY', 'ACCESS', 'FACILITY', 'ANALYTICS', 'SMART_CHARGE', 'SMART_ENERGY'];
const { values: a } = parseArgs({
  options: {
    email: { type: 'string' },
    name: { type: 'string' },
    org: { type: 'string' },
    condo: { type: 'string' },
    address: { type: 'string' },
    city: { type: 'string' },
    modules: { type: 'string', default: 'CORE,COMMUNITY,PAY,ACCESS,FACILITY,ANALYTICS' },
  },
});

const fail = (m) => {
  console.error(`✘ ${m}`);
  process.exit(1);
};
const password = process.env.BOOTSTRAP_PASSWORD ?? '';
for (const k of ['email', 'name', 'org', 'condo']) if (!a[k]?.trim()) fail(`Falta --${k}.`);
if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a.email)) fail('Correo inválido.');
if (password.length < 12) fail('BOOTSTRAP_PASSWORD debe tener al menos 12 caracteres.');
const mods = a.modules.split(',').map((m) => m.trim().toUpperCase()).filter(Boolean);
const bad = mods.filter((m) => !MODULES.includes(m));
if (bad.length) fail(`Módulos desconocidos: ${bad.join(', ')}.`);
if (!mods.includes('CORE')) mods.unshift('CORE');

const prisma = new PrismaClient();
try {
  if (await prisma.user.count({ where: { isSuperAdmin: true } }))
    fail('Ya existe un superadministrador: este script sólo prepara una base nueva.');
  const email = a.email.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(password, 10);
  const r = await prisma.$transaction(async (tx) => {
    const user = await tx.user.upsert({
      where: { email },
      create: { email, fullName: a.name.trim(), passwordHash, isSuperAdmin: true },
      update: { fullName: a.name.trim(), passwordHash, isSuperAdmin: true, active: true },
    });
    const org = await tx.organization.create({ data: { name: a.org.trim(), email } });
    const condo = await tx.condominium.create({
      data: {
        organizationId: org.id,
        name: a.condo.trim(),
        address: a.address?.trim() || null,
        ...(a.city?.trim() ? { city: a.city.trim() } : {}),
        modules: { create: MODULES.map((key) => ({ key, enabled: mods.includes(key) })) },
      },
    });
    await tx.membership.create({ data: { userId: user.id, condominiumId: condo.id, role: 'SUPER_ADMIN' } });
    await tx.auditLog.create({
      data: { condominiumId: condo.id, userId: user.id, action: 'PLATFORM_BOOTSTRAP', entity: 'Condominium', entityId: condo.id },
    });
    return { user, org, condo };
  });
  console.log(`✔ Superadministrador ${r.user.email}`);
  console.log(`✔ Organización «${r.org.name}» y condominio «${r.condo.name}» (${mods.join(', ')})`);
  console.log('Ingresá al panel con ese correo y creá el personal desde Configuración.');
} finally {
  await prisma.$disconnect();
}
