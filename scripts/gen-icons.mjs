#!/usr/bin/env node
/**
 * Genera los íconos de la web y de la app copiándolos TAL CUAL de los prototipos:
 *  - docs/prototipos/admin-v0.1.html          `const IC={...}` → apps/web-admin/src/components/icons.generated.tsx
 *  - docs/prototipos/app-residente-v0.3.html  `const I={...}`  → apps/mobile/src/icons.generated.tsx
 * Uso: node scripts/gen-icons.mjs   (volver a correrlo si cambia un prototipo; no editar los .generated a mano)
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function readIconMap(file, varName) {
  const html = readFileSync(join(root, file), 'utf8');
  const start = html.indexOf(`const ${varName}={`);
  if (start < 0) throw new Error(`No encontré const ${varName} en ${file}`);
  const end = html.indexOf('};', start);
  const literal = html.slice(start + `const ${varName}=`.length, end + 1);
  // Objeto literal con strings: se interpreta como JSON tras normalizar comillas y claves.
  const json = literal.replace(/([{,])([a-zA-Z_]\w*):'/g, '$1"$2":\'').replace(/'([^']*)'/g, (_, s) => JSON.stringify(s));
  return JSON.parse(json);
}

/** Convierte '<path d=".."/><rect x=".."/>' en una lista de {tag, attrs}. */
function parseShapes(markup) {
  const shapes = [];
  const re = /<(path|rect|circle)\s+([^>]*?)\/>/g;
  let m;
  while ((m = re.exec(markup))) {
    const attrs = {};
    for (const a of m[2].matchAll(/([a-z-]+)="([^"]*)"/g)) attrs[a[1]] = a[2];
    shapes.push({ tag: m[1], attrs });
  }
  const rebuilt = shapes.map((s) => `<${s.tag} ${Object.entries(s.attrs).map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join('');
  if (rebuilt.replace(/\s/g, '') !== markup.replace(/\s/g, '')) throw new Error(`Forma no soportada: ${markup}`);
  return shapes;
}

const jsx = (shapes, cap) =>
  shapes
    .map((s) => {
      const tag = cap ? s.tag[0].toUpperCase() + s.tag.slice(1) : s.tag;
      return `<${tag} ${Object.entries(s.attrs).map(([k, v]) => `${k}="${v}"`).join(' ')} />`;
    })
    .join('');

const banner = (src, v) =>
  `/* Archivo generado por scripts/gen-icons.mjs desde ${src} (\`const ${v}\`). No editar a mano. */\n`;

// Web
const ic = readIconMap('docs/prototipos/admin-v0.1.html', 'IC');
let web = banner('docs/prototipos/admin-v0.1.html', 'IC');
web += `import type { ReactElement } from 'react';\n\nexport const IC = {\n`;
for (const [k, v] of Object.entries(ic)) web += `  ${k}: <>${jsx(parseShapes(v), false)}</>,\n`;
web += `} satisfies Record<string, ReactElement>;\n\nexport type IconName = keyof typeof IC;\n`;
writeFileSync(join(root, 'apps/web-admin/src/components/icons.generated.tsx'), web);

// Móvil
const ia = readIconMap('docs/prototipos/app-residente-v0.3.html', 'I');
const tags = new Set();
const entries = Object.entries(ia).map(([k, v]) => {
  const shapes = parseShapes(v);
  shapes.forEach((s) => tags.add(s.tag[0].toUpperCase() + s.tag.slice(1)));
  return `  ${k}: <>${jsx(shapes, true)}</>,\n`;
});
let mob = banner('docs/prototipos/app-residente-v0.3.html', 'I');
mob += `import type { ReactElement } from 'react';\nimport { ${[...tags].sort().join(', ')} } from 'react-native-svg';\n\nexport const I = {\n${entries.join('')}} satisfies Record<string, ReactElement>;\n\nexport type IconName = keyof typeof I;\n`;
writeFileSync(join(root, 'apps/mobile/src/icons.generated.tsx'), mob);

console.log(`Íconos generados: web ${Object.keys(ic).length}, app ${Object.keys(ia).length}`);
