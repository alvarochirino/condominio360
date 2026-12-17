#!/usr/bin/env node
/**
 * Capturas del prototipo y de la implementación, lado a lado, en docs/capturas/<pantalla>.png.
 * Cada PNG tiene una fila por combinación (tamaño × claro/oscuro): a la izquierda el prototipo,
 * a la derecha lo construido.
 *
 * Requisitos (ver CLAUDE.md §5):
 *   - API + datos de demostración levantados (npm run dev:api, npm run db:seed).
 *   - Panel web en http://localhost:5173 (npm run dev:web).
 *   - App exportada para web: cd apps/mobile && npx expo export --platform web --output-dir dist-web
 *     (con EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1). Este script la sirve en :8081, que ya
 *     está en CORS_ORIGINS. Con --export la exporta antes de capturar.
 *
 * Uso:
 *   node scripts/compare-screens.mjs                 # todas las pantallas
 *   node scripts/compare-screens.mjs marco-web       # sólo una (o varias separadas por espacio)
 *   node scripts/compare-screens.mjs --export        # re-exporta la app antes
 *
 * Variables: WEB_URL, APP_PORT, ADMIN_EMAIL, CORP_EMAIL, RESIDENT_EMAIL, DEMO_PASSWORD.
 *
 * Para agregar una pantalla en las fases siguientes, sumá una entrada a SCREENS con su `proto`
 * (archivo + preparación) y su `impl` (ruta + preparación).
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(root, 'docs', 'capturas');
const WEB_URL = process.env.WEB_URL ?? 'http://localhost:5173';
const APP_PORT = Number(process.env.APP_PORT ?? 8081);
const APP_URL = `http://localhost:${APP_PORT}`;
const APP_DIR = join(root, 'apps', 'mobile', 'dist-web');
const PASSWORD = process.env.DEMO_PASSWORD ?? 'Demo2026!';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@toborochi.bo';
const RESIDENT_EMAIL = process.env.RESIDENT_EMAIL ?? 'residente@toborochi.bo';
const CORP_EMAIL = process.env.CORP_EMAIL ?? 'superadmin@condominio360.bo';

const VIEWPORTS = { escritorio: { width: 1400, height: 900 }, movil: { width: 390, height: 844 } };
const SCHEMES = ['light', 'dark'];

const protoUrl = (file, hash = '') => pathToFileURL(join(root, 'docs', 'prototipos', file)).href + hash;

/** Espera a que carguen las fuentes web y se asiente la interfaz. */
async function settle(page, ms = 800) {
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(ms);
}

/**
 * La API limita el inicio de sesión a 10 por minuto. Por eso se inicia sesión una sola vez por
 * usuario y origen, se guarda lo que la app dejó en localStorage y se reinyecta en cada captura.
 */
const sessions = new Map();

async function withSession(page, base, email, doLogin) {
  const key = `${base}|${email}`;
  const saved = sessions.get(key);
  if (saved) {
    await page.addInitScript((items) => {
      for (const [k, v] of items) localStorage.setItem(k, v);
    }, saved);
    await page.goto(base + '/');
    return;
  }
  await page.goto(base + '/');
  await page.evaluate(() => localStorage.clear());
  await page.goto(base + '/');
  await doLogin(page);
  sessions.set(key, await page.evaluate(() => Object.entries(localStorage)));
}

const API_URL = process.env.API_URL ?? 'http://localhost:3000/api/v1';

/**
 * El prototipo muestra «Cargar» con una carga en curso. Para comparar la misma vista se inicia una carga real
 * por la API en EV-01 (el cargador del simulador OCPP) si el residente no tiene ninguna activa.
 */
async function ensureActiveCharge() {
  const call = async (token, method, path, body, condo) => {
    const res = await fetch(API_URL + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(condo ? { 'X-Condominium-Id': condo } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    return { status: res.status, data: text ? JSON.parse(text) : undefined };
  };
  const login = await call(null, 'POST', '/auth/login', { email: RESIDENT_EMAIL, password: PASSWORD });
  if (login.status !== 200) throw new Error(`login ${RESIDENT_EMAIL}: ${login.status}`);
  const R = (m, p, b) => call(login.data.accessToken, m, p, b, login.data.user.memberships[0].condominiumId);
  const active = await R('GET', '/smartcharge/sessions?mine=true&active=true');
  if (active.data?.length) return;
  const cp = (await R('GET', '/smartcharge/chargers')).data.find((c) => c.chargePointId === 'TOBOROCHI-CP01');
  const conn = cp?.connectors.find((k) => k.status === 'AVAILABLE');
  if (!conn) throw new Error('EV-01 sin conector disponible: ¿está corriendo el simulador OCPP?');
  const start = await R('POST', '/smartcharge/sessions/start', { connectorId: conn.id, targetSoc: 80, billing: 'EXPENSAS', vehicleKind: 'AUTO', startSoc: 30, vehicleLabel: 'BYD Dolphin', batteryKwh: 45 });
  if (start.status !== 201) throw new Error(`no se pudo iniciar la carga: ${start.status} ${JSON.stringify(start.data)}`);
  for (let i = 0; i < 30; i++) {
    const s = await R('GET', `/smartcharge/sessions/${start.data.id}`);
    if (s.data?.status === 'ACTIVE') return;
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('la carga no pasó a ACTIVE');
}

const loginWeb = (page, email) =>
  withSession(page, WEB_URL, email, async (p) => {
    await p.locator('input[type=email]').fill(email);
    await p.locator('input[type=password]').fill(PASSWORD);
    await p.getByRole('button', { name: 'Ingresar' }).click();
    await p.locator('aside nav').waitFor({ timeout: 15000 });
  });

const loginApp = (page, email) =>
  withSession(page, APP_URL, email, async (p) => {
    const inputs = p.locator('input');
    await inputs.first().waitFor({ timeout: 20000 });
    await inputs.nth(0).fill(email);
    await inputs.nth(1).fill(PASSWORD);
    await p.getByRole('button', { name: 'Ingresar' }).click();
    await p.getByText('Inicio', { exact: true }).first().waitFor({ timeout: 20000 });
  });

/**
 * Pantallas a comparar. `viewports` por defecto: escritorio y móvil.
 * La app se compara sólo en móvil: en 1400×900 el prototipo muestra el teléfono sobre un escenario
 * y la app real ocupa toda la ventana, así que esa comparación no aporta.
 */
const SCREENS = {
  'marco-web': {
    title: 'Panel web · marco y Control Room (administrador local)',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#control'));
    },
    impl: async (page) => {
      await loginWeb(page, ADMIN_EMAIL);
      await page.locator('#ch text').first().waitFor({ timeout: 15000 }); // curva dibujada
    },
  },
  'control-room': {
    title: 'Control Room · perfil corporativo (como el prototipo por defecto)',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#control'));
    },
    impl: async (page) => {
      await loginWeb(page, CORP_EMAIL);
      await page.locator('#ch text').first().waitFor({ timeout: 15000 }); // curva dibujada
    },
  },
  ...Object.fromEntries(
    [
      ['copropietarios', 'comunidad', '/unidades', 'Copropietarios y unidades', '#uTab tr'],
      ['finanzas', 'finanzas', '/finanzas', 'Expensas y pagos', '.bars .bar'],
      ['reservas', 'reservas', '/reservas', 'Áreas comunes y reservas', '#rS option'],
      ['accesos', 'accesos', '/accesos', 'Accesos, visitas y paquetería', 'table.stack tbody tr'],
    ].map(([name, hash, path, title, ready]) => [
      name,
      {
        title: `${title} (administrador local)`,
        proto: async (page) => {
          await page.goto(protoUrl('admin-v0.1.html', `#${hash}`));
          await page.selectOption('#rsel', 'local');
          await page.waitForTimeout(300);
        },
        impl: async (page) => {
          await loginWeb(page, ADMIN_EMAIL);
          await page.goto(WEB_URL + path);
          await page.locator(ready).first().waitFor({ state: 'attached', timeout: 15000 });
        },
      },
    ]),
  ),
  'movilidad-electrica': {
    title: 'Movilidad eléctrica (administrador local)',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#ev'));
      await page.selectOption('#rsel', 'local');
      await page.waitForSelector('#evC article');
    },
    impl: async (page) => {
      await loginWeb(page, ADMIN_EMAIL);
      await page.goto(WEB_URL + '/smart-charge');
      await page.locator('h1', { hasText: 'Movilidad eléctrica' }).waitFor({ timeout: 15000 });
      await page.locator('.chgs article').first().waitFor({ timeout: 15000 });
    },
  },
  mantenimiento: {
    title: 'Infraestructura y mantenimiento (administrador local)',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#facility'));
      await page.selectOption('#rsel', 'local');
      await page.waitForSelector('#fOT');
    },
    impl: async (page) => {
      await loginWeb(page, ADMIN_EMAIL);
      await page.goto(WEB_URL + '/mantenimiento');
      await page.locator('h1', { hasText: 'Infraestructura y mantenimiento' }).waitFor({ timeout: 15000 });
      await page.locator('table.stack tbody tr').first().waitFor({ state: 'attached', timeout: 15000 });
    },
  },
  energia: {
    title: 'Gestión energética · EMS (administrador local)',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#energia'));
      await page.selectOption('#rsel', 'local');
      await page.waitForSelector('#emNow dt');
    },
    impl: async (page) => {
      await loginWeb(page, ADMIN_EMAIL);
      await page.goto(WEB_URL + '/energia');
      await page.locator('h1', { hasText: 'Gestión energética · EMS' }).waitFor({ timeout: 15000 });
      await page.locator('#ch text').first().waitFor({ timeout: 15000 });
      await page.locator('table.stack tbody tr').first().waitFor({ state: 'attached', timeout: 15000 });
    },
  },
  indicadores: {
    title: 'Indicadores · perfil corporativo (con comparación entre condominios)',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#analytics'));
      await page.waitForSelector('.bars .bar');
    },
    impl: async (page) => {
      await loginWeb(page, CORP_EMAIL);
      await page.goto(WEB_URL + '/indicadores');
      await page.locator('.bars .bar').first().waitFor({ timeout: 15000 });
    },
  },
  plataforma: {
    title: 'Plataforma multicondominio (perfil corporativo)',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#plataforma'));
      await page.waitForSelector('.phase');
    },
    impl: async (page) => {
      await loginWeb(page, CORP_EMAIL);
      await page.goto(WEB_URL + '/plataforma');
      await page.locator('.phase').first().waitFor({ timeout: 15000 });
      await page.locator('table tbody tr td').first().waitFor({ timeout: 15000 });
    },
  },
  'estado-cuenta': {
    title: 'Estado de cuenta (openStatement) desde Copropietarios',
    proto: async (page) => {
      await page.goto(protoUrl('admin-v0.1.html', '#comunidad'));
      await page.selectOption('#rsel', 'local');
      await page.locator('#uTab tr', { hasText: 'C-07' }).click();
      await page.locator('#fPay').waitFor();
    },
    impl: async (page) => {
      await loginWeb(page, ADMIN_EMAIL);
      await page.goto(WEB_URL + '/unidades');
      await page.locator('#uTab tr', { hasText: 'C-07' }).first().click();
      await page.locator('#fPay').waitFor({ timeout: 15000 });
    },
  },
  'marco-app': {
    title: 'App residente · marco e Inicio',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.getByText('Inicio', { exact: true }).first().waitFor({ timeout: 20000 });
    },
  },
  'pagos-app': {
    title: 'App residente · Pagos',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=pagos]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/payments');
      await page.getByText('Estado de cuenta').first().waitFor({ timeout: 20000 });
    },
  },
  'cargar-app': {
    title: 'App residente · Cargar',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=cargar]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await ensureActiveCharge();
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/charge');
      await page.getByText('Cargá tu vehículo').first().waitFor({ timeout: 20000 });
    },
  },
  'packs-app': {
    title: 'App residente · Promos de carga',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=cargar]').click(); document.querySelector('[data-a=push][data-v=packs]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/packs');
      await page.getByText('Packs disponibles').first().waitFor({ timeout: 20000 });
    },
  },
  'creserve-app': {
    title: 'App residente · Reservar carga',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=cargar]').click(); document.querySelector('[data-a=cnew][data-v=res]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/creserve?mode=res');
      await page.getByText('¿Cuándo?').first().waitFor({ timeout: 20000 });
    },
  },
  'reservas-app': {
    title: 'App residente · Reservá',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=reservas]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/reservations');
      await page.getByText("Reservá").first().waitFor({ timeout: 20000 });
    },
  },
  'reservar-app': {
    title: 'App residente · Reservar un área',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=reservas]').click(); document.querySelector('[data-a=area][data-v=salon]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/reservations');
      await page.getByText("Salón de eventos").first().waitFor({ timeout: 20000 });
      await page.getByText('Salón de eventos').first().click();
      await page.getByText('Elegí una fecha en el calendario.').first().waitFor({ timeout: 20000 });
    },
  },
  'mas-app': {
    title: 'App residente · Más',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/more');
      await page.getByText("Portería 24 horas").first().waitFor({ timeout: 20000 });
    },
  },
  'agenda-app': {
    title: 'App residente · Agenda',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=agenda]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/agenda');
      await page.getByText("Agenda del condominio").first().waitFor({ timeout: 20000 });
    },
  },
  'servicios-app': {
    title: 'App residente · Servicios',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=servicios]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/services');
      await page.getByText("Mis pedidos").first().waitFor({ timeout: 20000 });
    },
  },
  'paquetes-app': {
    title: 'App residente · Paquetes y delivery',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=paquetes]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/(resident)/parcels');
      await page.getByText("Autorizar un delivery").first().waitFor({ timeout: 20000 });
    },
  },
  'visitas-app': {
    title: 'App residente · Visitas',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=visitas]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/(resident)/visits');
      await page.getByText("Autorizar una visita").first().waitFor({ timeout: 20000 });
    },
  },
  ...Object.fromEntries(
    [
      // [nombre, título, preparación del prototipo, ruta de la app, texto que indica pantalla lista, clic previo en la app]
      ['pagar-app', 'Pagar', () => { document.querySelector('#tabs [data-v=pagos]').click(); document.querySelector('[data-a=push][data-v=pagar]').click(); }, '/pagar', 'Pagar'],
      ['notas-app', 'Notificaciones', () => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=notas]').click(); }, '/notifications', 'Notificaciones'],
      ['cam-app', 'Cámara en vivo', () => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=camaras]').click(); document.querySelector('[data-a=cam][data-v=porteria]').click(); }, '/cam?key=porteria', 'Hablar con portería'],
      ['video-app', 'Video animado', () => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=changos]').click(); document.querySelector('[data-a=video][data-v=normas]').click(); document.querySelector('[data-a=vplay]').click(); }, '/changos', 'Escena 1 de', 'Las normas del condominio en un ratito'],
      ['quiz-app', '¿Qué harías vos?', () => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=changos]').click(); document.querySelector('[data-a=game][data-v=quiz]').click(); }, '/quiz', 'Pregunta 1 de'],
      ['waste-app', 'Separá la basura', () => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=changos]').click(); document.querySelector('[data-a=game][data-v=waste]').click(); }, '/waste', '¿En qué basurero va?'],
    ].map(([name, title, prep, path, ready, click]) => [
      name,
      {
        title: `App residente · ${title}`,
        viewports: ['movil'],
        needsApp: true,
        proto: async (page) => {
          await page.goto(protoUrl('app-residente-v0.3.html'));
          await page.evaluate(prep);
          await settle(page);
        },
        impl: async (page) => {
          await loginApp(page, RESIDENT_EMAIL);
          await page.goto(APP_URL + path);
          if (click) await page.getByText(click).first().click();
          await page.getByText(ready).first().waitFor({ timeout: 20000 });
          // El video corre igual que el prototipo (pausa en la escena 1): se pausa al instante en ambos.
          if (name === 'video-app') await page.getByText('Pausa').first().click();
        },
      },
    ]),
  ),
  'verde-app': {
    title: 'App residente · Verde Toborochi',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=verde]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/verde');
      await page.getByText('Captura estimada de los árboles').first().waitFor({ timeout: 20000 });
    },
  },
  'arbol-app': {
    title: 'App residente · Árbol adoptado',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=verde]').click(); document.querySelector('[data-a=tree][data-v="A-014"]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/verde');
      await page.getByText('Tajibo morado · A-014').first().click();
      await page.getByText('Carnet de guardián').first().waitFor({ timeout: 20000 });
    },
  },
  'velatacuses-app': {
    title: 'App residente · Rincón de los velatacuses (prototipo: changos)',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=changos]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/velatacuses');
      await page.getByText('puntos de guardián').first().waitFor({ timeout: 20000 });
    },
  },
  'camaras-app': {
    title: 'App residente · Cámaras',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=camaras]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/cameras');
      await page.getByText("Portería principal").first().waitFor({ timeout: 20000 });
    },
  },
  'perfil-app': {
    title: 'App residente · Mi perfil',
    viewports: ['movil'],
    needsApp: true,
    proto: async (page) => {
      await page.goto(protoUrl('app-residente-v0.3.html'));
      await page.evaluate(() => { document.querySelector('#tabs [data-v=mas]').click(); document.querySelector('[data-a=push][data-v=perfil]').click(); });
      await settle(page);
    },
    impl: async (page) => {
      await loginApp(page, RESIDENT_EMAIL);
      await page.goto(APP_URL + '/perfil');
      await page.getByText("Avisos que querés recibir").first().waitFor({ timeout: 20000 });
    },
  },
};

function serveStatic(dir, port) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.svg': 'image/svg+xml' };
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    let file = join(dir, path);
    if (!file.startsWith(dir) || !existsSync(file) || statSync(file).isDirectory()) {
      file = existsSync(join(dir, path, 'index.html')) ? join(dir, path, 'index.html') : join(dir, 'index.html');
    }
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, () => resolve(server));
  });
}

async function reachable(url) {
  try {
    const r = await fetch(url);
    return r.ok || r.status < 500;
  } catch {
    return false;
  }
}

/** Arma el PNG lado a lado con una fila por combinación. */
async function compose(browser, name, title, rows) {
  const img = (buf) => `data:image/png;base64,${buf.toString('base64')}`;
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#e9e7e0;font:14px/1.4 system-ui,sans-serif;color:#23292b;padding:20px}
    h1{font-size:20px;margin:0 0 16px}
    .r{margin-bottom:26px}.r h2{font-size:14px;margin:0 0 8px;color:#5c6563;font-weight:600}
    .p{display:flex;gap:16px;align-items:flex-start}
    figure{margin:0;background:#fff;border:1px solid #dcdad3;border-radius:10px;padding:8px}
    figcaption{font-weight:700;margin-bottom:6px}
    img{display:block}
  </style></head><body><h1>${title}</h1>${rows
    .map(
      (r) => `<div class="r"><h2>${r.label}</h2><div class="p">
        <figure><figcaption>Prototipo</figcaption><img src="${img(r.proto)}" width="${r.w}"></figure>
        <figure><figcaption>Implementación</figcaption><img src="${img(r.impl)}" width="${r.w}"></figure></div></div>`,
    )
    .join('')}</body></html>`;
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  await page.setContent(html);
  await page.waitForTimeout(200);
  const file = join(OUT, `${name}.png`);
  await page.screenshot({ path: file, fullPage: true });
  await page.close();
  return file;
}

async function main() {
  const args = process.argv.slice(2);
  const wanted = args.filter((a) => !a.startsWith('--'));
  const names = wanted.length ? wanted : Object.keys(SCREENS);
  for (const n of names) if (!SCREENS[n]) throw new Error(`Pantalla desconocida: ${n}. Disponibles: ${Object.keys(SCREENS).join(', ')}`);

  if (args.includes('--export')) {
    const r = spawnSync('npx', ['expo', 'export', '--platform', 'web', '--output-dir', 'dist-web'], {
      cwd: join(root, 'apps', 'mobile'),
      stdio: 'inherit',
      shell: true,
      env: { ...process.env, EXPO_PUBLIC_API_URL: process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1' },
    });
    if (r.status !== 0) throw new Error('Falló expo export');
  }

  const needWeb = names.some((n) => !SCREENS[n].needsApp);
  if (needWeb && !(await reachable(WEB_URL))) throw new Error(`No responde el panel web en ${WEB_URL}. Levantalo con: npm run dev:web`);
  let server;
  if (names.some((n) => SCREENS[n].needsApp)) {
    if (!existsSync(join(APP_DIR, 'index.html'))) throw new Error('Falta la app exportada. Corré con --export o: cd apps/mobile && npx expo export --platform web --output-dir dist-web');
    server = await serveStatic(APP_DIR, APP_PORT);
  }

  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const name of names) {
      const s = SCREENS[name];
      const rows = [];
      for (const vp of s.viewports ?? Object.keys(VIEWPORTS)) {
        for (const scheme of SCHEMES) {
          const shot = async (prepare) => {
            const ctx = await browser.newContext({ viewport: VIEWPORTS[vp], colorScheme: scheme, locale: 'es-BO', timezoneId: 'America/La_Paz' });
            const page = await ctx.newPage();
            await prepare(page);
            await settle(page);
            const buf = await page.screenshot();
            await ctx.close();
            return buf;
          };
          const proto = await shot(s.proto);
          const impl = await shot(s.impl);
          const w = vp === 'movil' ? 390 : 700;
          rows.push({ label: `${vp === 'movil' ? 'Móvil 390×844' : 'Escritorio 1400×900'} · ${scheme === 'light' ? 'claro' : 'oscuro'}`, proto, impl, w });
          console.log(`  ✔ ${name} · ${vp} · ${scheme}`);
        }
      }
      const file = await compose(browser, name, s.title, rows);
      console.log(`→ ${file}`);
    }
  } finally {
    await browser.close();
    server?.close();
  }
}

main().catch((e) => {
  console.error(e.message ?? e);
  process.exit(1);
});
