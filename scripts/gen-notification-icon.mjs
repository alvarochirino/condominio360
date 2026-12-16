#!/usr/bin/env node
/**
 * Genera apps/mobile/assets/notification-icon.png (96×96) para la barra de estado de Android:
 * la silueta del ícono de la app (assets/icon.png: techo + rayo) en blanco sobre fondo transparente.
 * Android pinta sólo el canal alfa; un ícono a color se vería como un cuadrado blanco.
 * Las formas son las de icon.png (coordenadas en su lienzo de 1024 px); el rayo se separa del techo con un
 * margen transparente para que se distinga en tamaño chico.
 * Uso: node scripts/gen-notification-icon.mjs   (volver a correrlo si cambia el ícono de la app)
 */
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = 96;
const MARGIN = 5; // margen interno en px del ícono final

// Formas de assets/icon.png (1024×1024).
const ROOF = [[224, 640], [512, 352], [800, 640]]; // trazo con extremos redondeados
const ROOF_W = 80;
const BOLT = [[544, 480], [608, 480], [544, 576], [656, 576], [496, 784], [560, 640], [448, 640]];
const BOLT_HULL = [[544, 480], [608, 480], [656, 576], [496, 784], [448, 640]]; // contorno convexo del rayo
const GAP = 22; // separación rayo/techo (medida contra el contorno convexo: sin restos en los huecos del rayo)

function segDist(p, a, b) {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
function inPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
const polyDist = (p, poly) =>
  inPoly(p, poly) ? 0 : Math.min(...poly.map((a, i) => segDist(p, a, poly[(i + 1) % poly.length])));
const roofDist = (p) => Math.min(segDist(p, ROOF[0], ROOF[1]), segDist(p, ROOF[1], ROOF[2]));
const filled = (p) => inPoly(p, BOLT) || (roofDist(p) <= ROOF_W / 2 && polyDist(p, BOLT_HULL) > GAP);

// Caja de la silueta → cuadrado centrado.
const x0 = ROOF[0][0] - ROOF_W / 2, x1 = ROOF[2][0] + ROOF_W / 2;
const y0 = ROOF[1][1] - ROOF_W / 2, y1 = Math.max(...BOLT.map((p) => p[1]));
const side = Math.max(x1 - x0, y1 - y0);
const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
const scale = side / (OUT - 2 * MARGIN);

const png = new PNG({ width: OUT, height: OUT });
const S = 6; // submuestras por eje: bordes suaves
for (let oy = 0; oy < OUT; oy++) {
  for (let ox = 0; ox < OUT; ox++) {
    let hit = 0;
    for (let sy = 0; sy < S; sy++) {
      for (let sx = 0; sx < S; sx++) {
        const p = [cx + (ox - OUT / 2 + (sx + 0.5) / S) * scale, cy + (oy - OUT / 2 + (sy + 0.5) / S) * scale];
        if (filled(p)) hit++;
      }
    }
    const o = (oy * OUT + ox) * 4;
    png.data[o] = png.data[o + 1] = png.data[o + 2] = 255;
    png.data[o + 3] = Math.round((255 * hit) / (S * S));
  }
}
writeFileSync(join(root, 'apps/mobile/assets/notification-icon.png'), PNG.sync.write(png));
console.log('apps/mobile/assets/notification-icon.png (96×96, blanco sobre transparente)');
