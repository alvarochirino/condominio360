/**
 * Ilustraciones del prototipo de la app (docs/prototipos/app-residente-v0.3.html), portadas como cadenas SVG
 * idénticas para renderizarlas con `SvgXml` de react-native-svg: `slideArt`, `spaceSvg` y `ringSvg`.
 * Las animaciones CSS del prototipo (`bob`, `pulse`, `swing`, `shim`, `float`) no se reproducen.
 */

/** Tipos de publicación del carrusel (`STY`): etiqueta y color. Las claves son AnnouncementType. */
export const STY: Record<string, [string, string]> = {
  PAGO: ['Expensas', '#18764a'],
  ALQUILER: ['En alquiler', '#cf3d84'],
  OBRA: ['Trabajos en curso', '#b88300'],
  EVENTO: ['Evento', '#1d5bc9'],
  AVISO: ['Aviso', '#5b4fc4'],
};
export const sty = (type: string): [string, string] => STY[type] ?? STY.AVISO;

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** `spaceSvg(k)`: fotos de ejemplo de las áreas comunes (viewBox 320×200). */
export function spaceSvg(k: string, fallbackColor = '#18764a'): string {
  const A: Record<string, string> = {
    salon: `<rect width="320" height="200" fill="#2a2420"/><rect y="150" width="320" height="50" fill="#7a5a36"/>${range(8)
      .map(
        (i) =>
          `<path d="M${i * 44} 0 Q${i * 44 + 22} 38 ${i * 44 + 44} 0" fill="none" stroke="#f5c142" stroke-width="1.5"/>${range(3)
            .map((j) => `<circle cx="${i * 44 + 8 + j * 14}" cy="${12 + j * 6 - (j === 1 ? -6 : 0)}" r="3" fill="#ffe08a"/>`)
            .join('')}`,
      )
      .join('')}<rect x="40" y="60" width="240" height="70" fill="#8fc8de" opacity=".35"/><path d="M40 60h240v70H40zM120 60v70M200 60v70" fill="none" stroke="#5a4630" stroke-width="3"/>${range(3)
      .map(
        (i) =>
          `<g><ellipse cx="${70 + i * 90}" cy="160" rx="34" ry="9" fill="#f4f0e6"/><rect x="${66 + i * 90}" y="160" width="8" height="24" fill="#d8d2c4"/>${range(3)
            .map((j) => `<circle cx="${52 + i * 90 + j * 18}" cy="150" r="6" fill="${['#e0559a', '#36d4e7', '#f5c142'][j]}"/>`)
            .join('')}</g>`,
      )
      .join('')}<g><rect x="250" y="102" width="40" height="48" fill="#cf3d84"/><path d="M250 112h40M270 102v48" stroke="#fff" stroke-width="3"/></g>`,
    juegos: `<rect width="320" height="200" fill="#9fd3e4"/><rect y="130" width="320" height="70" fill="#3fa765"/><ellipse cx="160" cy="182" rx="110" ry="16" fill="#e1cf9c"/><path d="M106 70 L150 60 L194 70" stroke="#c03a22" stroke-width="7" fill="none"/><rect x="104" y="66" width="6" height="118" fill="#c03a22"/><rect x="190" y="66" width="6" height="118" fill="#c03a22"/><g><line x1="150" y1="66" x2="140" y2="146" stroke="#333" stroke-width="2"/><line x1="150" y1="66" x2="160" y2="146" stroke="#333" stroke-width="2"/><rect x="136" y="144" width="28" height="7" rx="2" fill="#1d5bc9"/></g><path d="M226 184 L226 104 L248 104 L294 184" fill="none" stroke="#f5c142" stroke-width="8"/><circle cx="52" cy="80" r="40" fill="#e0559a"/><circle cx="34" cy="64" r="20" fill="#f08cbd"/><path d="M52 120 C48 150 56 160 52 184" stroke="#8b9878" stroke-width="10"/>${range(5)
      .map((i) => `<path d="M${60 + i * 50} 18 l10 18 l-20 0z" fill="${['#e0559a', '#f5c142', '#36d4e7', '#45c587', '#7ea8ff'][i]}"/>`)
      .join('')}<path d="M40 18 H300" stroke="#fff" stroke-width="1.5"/>`,
    churrasquera: `<rect width="320" height="200" fill="#f2c27a"/><rect y="150" width="320" height="50" fill="#b07a46"/><path d="M20 70 L160 26 L300 70Z" fill="#6b4a2c"/><rect x="34" y="70" width="252" height="10" fill="#4e3520"/><rect x="40" y="80" width="8" height="74" fill="#4e3520"/><rect x="272" y="80" width="8" height="74" fill="#4e3520"/><rect x="110" y="104" width="100" height="50" fill="#5b6266"/><rect x="118" y="96" width="84" height="12" fill="#3b4245"/>${range(5)
      .map((i) => `<rect x="${124 + i * 16}" y="98" width="10" height="5" rx="2" fill="#8a3b1e"/>`)
      .join('')}<g fill="none" stroke="#fff" stroke-width="3" opacity=".7"><path d="M140 92c-6-10 6-14 0-26M160 92c-6-10 6-14 0-26M180 92c-6-10 6-14 0-26"/></g><rect x="226" y="126" width="54" height="28" fill="#f4f0e6"/><rect x="236" y="116" width="10" height="12" fill="#c03a22"/><rect x="254" y="118" width="10" height="10" fill="#18764a"/>`,
    piscina: `<rect width="320" height="200" fill="#8fd0ea"/><rect y="96" width="320" height="104" fill="#ece3cf"/><rect x="34" y="114" width="252" height="70" rx="10" fill="#1ea3c6"/><rect x="34" y="114" width="252" height="70" rx="10" fill="none" stroke="#fff" stroke-width="5"/><g fill="#c7f3ff" opacity=".85"><rect x="56" y="130" width="44" height="3" rx="1.5"/><rect x="140" y="148" width="64" height="3" rx="1.5"/><rect x="214" y="126" width="38" height="3" rx="1.5"/><rect x="90" y="166" width="54" height="3" rx="1.5"/></g><path d="M292 114 C288 74 298 52 292 22" stroke="#7d6a4e" stroke-width="7" fill="none"/><g fill="#2f8f57"><ellipse cx="274" cy="24" rx="26" ry="7" transform="rotate(-22 274 24)"/><ellipse cx="310" cy="24" rx="26" ry="7" transform="rotate(26 310 24)"/><ellipse cx="292" cy="16" rx="7" ry="24"/></g><g><rect x="12" y="100" width="34" height="9" rx="3" fill="#fff"/><path d="M22 100 L28 72 L34 100" fill="#cf3d84"/><path d="M14 74 Q28 60 44 74Z" fill="#cf3d84"/></g>`,
  };
  const art = A[k] ?? `<rect width="320" height="200" fill="${fallbackColor}"/>`;
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">${art}</svg>`;
}

/** `slideArt(a, type)`: ilustraciones del carrusel de portada (viewBox 360×282). */
/** `month`: mes del calendario de la ilustración `cal` (el prototipo dice DICIEMBRE). */
export function slideArt(a: string | null, type: string, month = 'DICIEMBRE'): string {
  const key = a ?? 'none';
  const sky = (c1: string, c2: string) =>
    `<defs><linearGradient id="sg${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="360" height="282" fill="url(#sg${key})"/>`;
  const A: Record<string, () => string> = {
    cal: () =>
      sky('#1f8a5a', '#0e3626') +
      `<g transform="translate(112 26) rotate(-6)"><rect width="150" height="150" rx="16" fill="#fff"/><rect width="150" height="40" rx="16" fill="#c03a22"/><rect y="24" width="150" height="16" fill="#c03a22"/><text x="75" y="30" text-anchor="middle" font-size="16" font-weight="800" fill="#fff" font-family="PlusJakartaSans_800ExtraBold">${month}</text><text x="75" y="118" text-anchor="middle" font-size="68" font-weight="800" fill="#1d2426" font-family="PlusJakartaSans_800ExtraBold">10</text><circle cx="75" cy="96" r="44" fill="none" stroke="#c03a22" stroke-width="4" stroke-dasharray="6 5"/></g>${range(3)
        .map((i) => `<g transform="translate(${54 + i * 14} ${118 - i * 10})"><ellipse rx="26" ry="9" fill="#f5c142"/><ellipse rx="26" ry="9" cy="-6" fill="#ffd36b"/><text y="-2" text-anchor="middle" font-size="9" font-weight="800" fill="#8a6200">Bs</text></g>`)
        .join('')}`,
    salon: () => `<g transform="translate(-45 0) scale(1.41)">${spaceSvg('salon').replace(/^<svg[^>]*>|<\/svg>$/g, '')}</g>`,
    solar: () =>
      sky('#2a7fd0', '#9fd8ec') +
      `<rect y="200" width="360" height="82" fill="#43a96a"/><rect x="60" y="150" width="240" height="56" fill="#efe9dc"/><rect x="48" y="140" width="264" height="12" fill="#40474a"/>${range(7)
        .map((i) => `<path d="M${56 + i * 36} 138 l32 0 l-6 -18 l-32 0z" fill="${i < 5 ? '#1d5bc9' : 'none'}" stroke="#9cc0ff" stroke-width="1.2" ${i >= 5 ? 'stroke-dasharray="4 3"' : ''}/>`)
        .join('')}<path d="M322 200 V40 M322 44 H200 M210 44 V88" stroke="#f5c142" stroke-width="6" fill="none"/><path d="M322 60 l-20 0 M322 90 l-20 0 M322 120 l-20 0" stroke="#e0ab18" stroke-width="3"/><rect x="196" y="88" width="28" height="16" fill="#1d5bc9" stroke="#9cc0ff"/><g transform="translate(268 116)"><circle cx="0" cy="0" r="7" fill="#6b4a32"/><path d="M-9 -3 a9 7 0 0 1 18 0z" fill="#f5c142"/><rect x="-6" y="7" width="12" height="18" rx="4" fill="#f57c00"/></g><circle cx="70" cy="56" r="24" fill="#ffe08a"/>`,
    navidad: () =>
      `<rect width="360" height="282" fill="#14214a"/>${range(26)
        .map((i) => `<circle cx="${(i * 53) % 360}" cy="${(i * 31) % 130}" r="${1 + (i % 2)}" fill="#fff" opacity=".8"/>`)
        .join('')}<rect y="210" width="360" height="72" fill="#1b4d33"/><path d="M180 40 L250 200 H110Z" fill="#18764a"/><path d="M180 40 L232 160 H128Z" fill="#1f8a5a"/><rect x="170" y="200" width="20" height="18" fill="#7a5a36"/><path d="M180 26 l5 11 12 1 -9 8 3 12 -11 -6 -11 6 3 -12 -9 -8 12 -1z" fill="#f5c142"/>${range(18)
        .map((i) => {
          const t = i / 18;
          const y = 60 + t * 136;
          const w = (y - 40) * 0.42;
          return `<circle cx="${180 + (i % 2 ? 1 : -1) * w * (((i * 7) % 10) / 10)}" cy="${y}" r="4" fill="${['#ffe08a', '#e0559a', '#36d4e7'][i % 3]}"/>`;
        })
        .join('')}`,
    deposito: () =>
      sky('#8fd0ea', '#d9efe2') +
      `<rect y="214" width="360" height="68" fill="#9c9a94"/><rect x="40" y="70" width="280" height="146" fill="#d9d4c8"/><rect x="30" y="60" width="300" height="14" fill="#40474a"/><rect x="90" y="96" width="130" height="120" fill="#b8b4aa"/>${range(9)
        .map((i) => `<rect x="90" y="${100 + i * 13}" width="130" height="2" fill="#9c988e"/>`)
        .join('')}<rect x="236" y="120" width="60" height="40" rx="4" fill="#cf3d84"/><text x="266" y="137" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">SE</text><text x="266" y="150" text-anchor="middle" font-size="9" font-weight="800" fill="#fff">ALQUILA</text><g transform="translate(240 176)"><rect width="34" height="30" fill="#c9a46b"/><rect x="22" y="10" width="28" height="22" fill="#b8925a"/></g><text x="155" y="90" text-anchor="middle" font-size="12" font-weight="700" fill="#40474a">DEPÓSITO 2</text>`,
    bombas: () =>
      sky('#8fd0ea', '#e8f6f9') +
      `<rect y="216" width="360" height="66" fill="#43a96a"/><path d="M220 216 V120 M300 216 V120 M220 160 H300 M226 200 L294 130 M294 200 L226 130" stroke="#6b7275" stroke-width="5" fill="none"/><rect x="206" y="62" width="108" height="60" rx="10" fill="#1d5bc9"/><rect x="206" y="74" width="108" height="6" fill="#0e3a86"/><path d="M180 200 H120 V150" stroke="#9aa4a8" stroke-width="10" fill="none"/><rect x="60" y="170" width="70" height="40" rx="8" fill="#5b6266"/><circle cx="95" cy="190" r="12" fill="#c03a22"/><g transform="translate(150 120) rotate(-30)"><rect x="-4" y="0" width="8" height="46" rx="3" fill="#40474a"/><path d="M-12 -10 a12 12 0 1 0 24 0 l-6 6 h-12z" fill="#40474a"/></g><g transform="translate(150 200)"><path d="M0 -26 c-10 14 -10 22 0 22 c10 0 10 -8 0 -22z" fill="#1ea3c6"/></g>`,
    plantaton: () =>
      sky('#9fd3f0', '#e2f3e8') +
      `<rect y="196" width="360" height="86" fill="#43a96a"/><ellipse cx="180" cy="214" rx="150" ry="14" fill="#7a5a36" opacity=".5"/>${range(5)
        .map((i) => `<g transform="translate(${50 + i * 66} 206)"><rect x="-2" y="-30" width="4" height="30" fill="#7d6a4e"/><circle cx="0" cy="-40" r="${12 + (i % 2) * 4}" fill="${i % 2 ? '#9b59b6' : '#f5c142'}"/></g>`)
        .join('')}<g transform="translate(118 150)"><circle cx="0" cy="0" r="8" fill="#6b4a32"/><rect x="-7" y="8" width="14" height="22" rx="5" fill="#cf3d84"/><path d="M8 14 l18 -14 M26 0 l4 8 -10 2z" stroke="#40474a" stroke-width="3" fill="#9aa4a8"/></g><g transform="translate(250 154)"><circle cx="0" cy="0" r="7" fill="#8a5a30"/><rect x="-6" y="7" width="12" height="20" rx="5" fill="#1d5bc9"/></g><path d="M260 168 q12 -6 18 4" stroke="#1ea3c6" stroke-width="3" fill="none"/>`,
  };
  const body = A[key] ? A[key]() : sky(sty(type)[1], '#0e3626');
  return `<svg viewBox="0 0 360 282" preserveAspectRatio="xMidYMin slice">${body}</svg>`;
}

/**
 * `ringSvg(p, size, stroke, col)`: anillo de carga (fondo blanco 13 %, arco del color con punta redonda).
 * Se dibuja girado -90° (el contenedor `.ring svg` del prototipo rota el SVG).
 */
export function ringSvg(p: number, size: number, stroke: number, col: string, track = '#ffffff22'): string {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const h = size / 2;
  return `<svg viewBox="0 0 ${size} ${size}"><g transform="rotate(-90 ${h} ${h})"><circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/><circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="${col}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${c * Math.max(0, Math.min(1, p))} ${c}"/></g></svg>`;
}

/** Sol del botón de promociones (`.promo svg.sunb`). */
export const SUN_SVG = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="22" fill="#ffe08a"/>${range(12)
  .map((i) => `<rect x="48" y="6" width="4" height="14" rx="2" fill="#ffe08a" transform="rotate(${i * 30} 50 50)"/>`)
  .join('')}</svg>`;
