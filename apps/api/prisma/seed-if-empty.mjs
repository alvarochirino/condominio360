/**
 * Entorno "demo" en Railway: carga los datos del prototipo sólo si la base está vacía,
 * así un redespliegue no duplica cargos ni pagos. Para reiniciar la demo desde cero:
 *   npx prisma migrate reset --force   (borra todo, migra y vuelve a sembrar)
 */
import { execSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const users = await prisma.user.count();
await prisma.$disconnect();
if (users > 0) {
  console.log(`Seed omitido: la base ya tiene ${users} usuarios.`);
} else {
  console.log('Base vacía: cargando los datos de demostración…');
  execSync('npx prisma db seed', { stdio: 'inherit' });
}
