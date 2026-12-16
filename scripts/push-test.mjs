#!/usr/bin/env node
/**
 * Aviso de prueba a los teléfonos de un usuario (POST /notifications/test).
 * Uso (PowerShell):
 *   $env:API_URL="https://<api demo>/api/v1"; $env:EMAIL="residente@toborochi.bo"; $env:PASSWORD="Demo2026!"
 *   node scripts/push-test.mjs
 */
const API = (process.env.API_URL ?? 'http://localhost:3000/api/v1').replace(/\/$/, '');
const EMAIL = process.env.EMAIL;
const PASSWORD = process.env.PASSWORD;
if (!EMAIL || !PASSWORD) {
  console.error('✘ Faltan EMAIL y PASSWORD (y API_URL si no es local).');
  process.exit(1);
}

async function call(method, path, body, token) {
  const res = await fetch(API + path, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${data.message ?? ''}`.trim());
  return data;
}

try {
  const health = await call('GET', '/health');
  console.log(`API ${API}: ${health.status}`);
  const { accessToken } = await call('POST', '/auth/login', { email: EMAIL, password: PASSWORD });
  const { devices } = await call('POST', '/notifications/test', undefined, accessToken);
  if (devices === 0) {
    console.log(`⚠ ${EMAIL} no tiene teléfonos registrados: abrí el APK, iniciá sesión y aceptá el permiso de notificaciones.`);
  } else {
    console.log(`✔ Aviso de prueba enviado a ${devices} teléfono(s) de ${EMAIL}. Tiene que llegar en unos segundos.`);
    console.log('  Si no llega: logs del servicio api en Railway («Push rechazado por Expo» / «Fallo de envío push»).');
  }
} catch (e) {
  console.error(`✘ ${e.message}`);
  process.exit(1);
}
