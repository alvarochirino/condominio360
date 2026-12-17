import { createHmac, timingSafeEqual } from 'crypto';

/**
 * URLs firmadas para archivos privados (fotos de paquetes): `/files/:id?exp=<epoch s>&sig=<hmac>`.
 * Sirven en <img> y en avisos push, que no mandan el token; vencen solas.
 */
export function signature(secret: string, id: string, exp: number) {
  return createHmac('sha256', secret).update(`${id}.${exp}`).digest('base64url');
}

export function signedFileUrl(publicUrl: string, secret: string, id: string, ttlSeconds = 24 * 3600, now = Date.now()) {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  return `${publicUrl}/api/v1/files/${id}?exp=${exp}&sig=${signature(secret, id, exp)}`;
}

export function verifySignature(secret: string, id: string, exp: unknown, sig: unknown, now = Date.now()) {
  const e = Number(exp);
  if (!Number.isInteger(e) || typeof sig !== 'string' || e * 1000 < now) return false;
  const want = Buffer.from(signature(secret, id, e));
  const got = Buffer.from(sig);
  return want.length === got.length && timingSafeEqual(want, got);
}
