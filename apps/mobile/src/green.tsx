/**
 * Verde Toborochi y Rincón de los velatacuses: ilustraciones del prototipo (`treeArt`, `ANIM`/`animSvg`, `vidScene`,
 * `WASTE`, `BINS`) y piezas compartidas entre pantallas.
 */
import { Text, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { useQueryClient } from '@tanstack/react-query';
import type { PointsResult } from '@condominio360/shared';
import { spaceSvg } from './art';
import { Pill } from './kit';
import { body, tint, useTheme } from './theme';
import { useToast } from './ui';

const range = (n: number) => Array.from({ length: n }, (_, i) => i);

/** Prototipo `treeArt(sp,h)`: árbol que crece con la altura. */
export function treeArt(col: string, h: number, w = 72, hh = 80): string {
  const s = Math.min(1, 0.45 + h * 0.35);
  return `<svg viewBox="0 0 72 80" width="${w}" height="${hh}"><rect y="70" width="72" height="10" fill="#7a5a36"/><g transform="translate(36 72) scale(${s})"><rect x="-3" y="-40" width="6" height="40" fill="#7d6a4e"/><circle cx="0" cy="-46" r="20" fill="${col}"/><circle cx="-13" cy="-38" r="12" fill="${col}" opacity=".85"/><circle cx="13" cy="-38" r="12" fill="${col}" opacity=".85"/></g></svg>`;
}

/** Prototipo `ANIM`: árboles y animales del oriente. */
export const ANIM: Record<string, string> = {
  toborochi: '<rect width="80" height="80" fill="#fde7f1"/><path d="M40 74 C34 54 46 44 40 30" stroke="#8b9878" stroke-width="9" fill="none"/><ellipse cx="40" cy="58" rx="8" ry="12" fill="#8b9878"/><circle cx="40" cy="24" r="16" fill="#e0559a"/><circle cx="28" cy="30" r="10" fill="#f08cbd"/><circle cx="52" cy="30" r="10" fill="#c9407f"/>',
  tajibo: '<rect width="80" height="80" fill="#fff6d6"/><rect x="37" y="40" width="6" height="34" fill="#7d6a4e"/><circle cx="40" cy="30" r="18" fill="#f5c142"/><circle cx="26" cy="36" r="11" fill="#f7d36b"/><circle cx="54" cy="36" r="11" fill="#e0ab18"/>',
  paraba: '<rect width="80" height="80" fill="#e3f1ff"/><path d="M40 74 L46 50 L34 50Z" fill="#1d5bc9"/><ellipse cx="40" cy="42" rx="13" ry="18" fill="#c03a22"/><circle cx="42" cy="22" r="10" fill="#c03a22"/><path d="M50 20 l8 4 -8 4z" fill="#333"/><circle cx="44" cy="20" r="2" fill="#fff"/><path d="M28 40 C20 50 26 62 34 58Z" fill="#f5c142"/><path d="M26 46 C18 58 26 66 32 62Z" fill="#1d5bc9"/>',
  peta: '<rect width="80" height="80" fill="#e8f6ec"/><ellipse cx="40" cy="48" rx="24" ry="15" fill="#6b8e3a"/><path d="M24 46 h32 M32 36 v24 M48 36 v24" stroke="#4c6a26" stroke-width="2"/><circle cx="68" cy="48" r="7" fill="#9bb36a"/><circle cx="70" cy="46" r="1.5" fill="#222"/><rect x="24" y="58" width="7" height="8" rx="3" fill="#9bb36a"/><rect x="50" y="58" width="7" height="8" rx="3" fill="#9bb36a"/>',
  jochi: '<rect width="80" height="80" fill="#f5ecdf"/><ellipse cx="38" cy="48" rx="24" ry="14" fill="#9a6a3c"/><circle cx="60" cy="40" r="10" fill="#9a6a3c"/><circle cx="63" cy="38" r="1.8" fill="#222"/><ellipse cx="56" cy="30" rx="3" ry="5" fill="#7d5530"/><rect x="24" y="58" width="5" height="12" fill="#7d5530"/><rect x="46" y="58" width="5" height="12" fill="#7d5530"/>',
  tucan: '<rect width="80" height="80" fill="#e6f7f9"/><ellipse cx="34" cy="46" rx="13" ry="20" fill="#222"/><ellipse cx="36" cy="40" rx="7" ry="8" fill="#fff"/><path d="M42 32 C62 28 72 36 70 40 C60 42 50 42 42 40Z" fill="#f5a623"/><path d="M60 37 C66 37 70 39 70 40" stroke="#c03a22" stroke-width="3" fill="none"/><circle cx="40" cy="34" r="2.2" fill="#36d4e7"/>',
};
export const ANIM_NAME: Record<string, string> = { toborochi: 'Toborochi', tajibo: 'Tajibo', paraba: 'Paraba', peta: 'Peta', jochi: 'Jochi', tucan: 'Tucán' };
export const animSvg = (k: string) => `<svg viewBox="0 0 80 80">${ANIM[k]}</svg>`;

export function Anim({ k, size }: { k: string; size: number }) {
  return <SvgXml xml={animSvg(k)} width={size} height={size} />;
}

/** Prototipo `vidScene(k)`: escenas de los videos animados y de las normas. */
export function vidScene(k: string): string {
  const base = '<rect width="320" height="200" fill="#bfe8ef"/><rect y="150" width="320" height="50" fill="#43a96a"/>';
  const tobo = `<g><path d="M60 170 C52 140 66 120 58 96" stroke="#8b9878" stroke-width="14" fill="none" stroke-linecap="round"/><ellipse cx="60" cy="150" rx="12" ry="20" fill="#8b9878"/><circle cx="56" cy="138" r="2.5" fill="#222"/><circle cx="66" cy="138" r="2.5" fill="#222"/><path d="M55 146 q6 5 12 0" stroke="#222" stroke-width="2" fill="none"/>${range(12)
    .map((i) => `<circle cx="${58 + Math.cos((i / 12) * 6.28) * 24}" cy="${84 + Math.sin((i / 12) * 6.28) * 15}" r="${8 + (i % 3) * 2}" fill="${['#e0559a', '#f08cbd', '#c9407f'][i % 3]}"/>`)
    .join('')}</g>`;
  const A: Record<string, string> = {
    plaza: base + tobo + `<rect x="150" y="96" width="140" height="56" fill="#f4f0e6"/><rect x="142" y="90" width="156" height="8" fill="#40474a"/>${range(4).map((i) => `<path d="M${152 + i * 34} 88 l30 0 l-4 -12 l-30 0z" fill="#1d5bc9"/>`).join('')}`,
    bici:
      base +
      `<rect y="150" width="320" height="50" fill="#9c9a94"/><g transform="translate(40 0)"><circle cx="0" cy="170" r="14" fill="none" stroke="#222" stroke-width="4"/><circle cx="44" cy="170" r="14" fill="none" stroke="#222" stroke-width="4"/><path d="M0 170 l18 -24 h18 l8 24 M18 146 l-4 -10" stroke="#cf3d84" stroke-width="4" fill="none"/><circle cx="26" cy="116" r="8" fill="#6b4a32"/><rect x="22" y="124" width="10" height="20" rx="4" fill="#f5c142"/></g><g transform="translate(250 90)"><circle r="28" fill="#fff" stroke="#c03a22" stroke-width="7"/><text y="9" text-anchor="middle" font-size="26" font-weight="800" fill="#222">10</text></g>`,
    pool: base + spaceSvg('piscina').replace(/^<svg[^>]*>|<\/svg>$/g, '').replace('<rect width="320" height="200" fill="#8fd0ea"/>', ''),
    night: `<rect width="320" height="200" fill="#16234a"/><circle cx="260" cy="44" r="20" fill="#ffe08a"/><circle cx="268" cy="38" r="18" fill="#16234a"/>${range(18)
      .map((i) => `<circle cx="${(i * 53) % 320}" cy="${(i * 29) % 110}" r="1.5" fill="#fff"/>`)
      .join('')}<rect x="60" y="100" width="200" height="70" fill="#2a3560"/><rect x="80" y="116" width="34" height="24" fill="#ffe08a"/><rect x="200" y="116" width="34" height="24" fill="#3a4677"/><rect y="170" width="320" height="30" fill="#1b4d33"/><text x="160" y="80" text-anchor="middle" font-size="30" font-weight="800" fill="#fff">22:00</text>`,
    trash:
      base +
      [
        ['#18764a', 'Orgánico'],
        ['#1d5bc9', 'Reciclable'],
        ['#5b6266', 'No reciclable'],
        ['#c03a22', 'Pilas'],
      ]
        .map((b, i) => `<g transform="translate(${30 + i * 70} 96)"><rect width="54" height="60" rx="8" fill="${b[0]}"/><rect x="-4" y="-8" width="62" height="10" rx="4" fill="${b[0]}"/><text x="27" y="38" text-anchor="middle" font-size="9" font-weight="700" fill="#fff">${b[1]}</text></g>`)
        .join(''),
    curichi:
      '<rect width="320" height="200" fill="#bfe8ef"/><rect y="110" width="320" height="90" fill="#43a96a"/><ellipse cx="170" cy="160" rx="120" ry="28" fill="#1ea3c6"/><g><path d="M90 160 h40 M170 152 h50 M200 170 h40" stroke="#c7f3ff" stroke-width="3"/></g><g transform="translate(160 120)"><ellipse cx="0" cy="20" rx="22" ry="12" fill="#2a7a8c" opacity=".9"/><circle cx="-6" cy="14" r="3" fill="#fff"/><circle cx="6" cy="14" r="3" fill="#fff"/><path d="M-22 20 q-20 -10 -30 4 M22 20 q20 -10 30 4" stroke="#2a7a8c" stroke-width="5" fill="none"/></g>',
    drop: '<rect width="320" height="200" fill="#f2e2b8"/><path d="M0 150 Q80 140 160 152 T320 148 V200 H0Z" fill="#c9a46b"/><path d="M160 40 C190 80 200 100 200 120 A40 40 0 0 1 120 120 C120 100 130 80 160 40Z" fill="#1ea3c6"/><path d="M100 168 l10 -6 l8 8 l12 -10" stroke="#8a6a3a" stroke-width="3" fill="none"/>',
    tap: '<rect width="320" height="200" fill="#e8f6f9"/><rect x="80" y="40" width="160" height="16" rx="8" fill="#9aa4a8"/><rect x="150" y="56" width="20" height="30" fill="#9aa4a8"/><g><path d="M160 92 c-6 10 -6 16 0 16 c6 0 6 -6 0 -16z" fill="#1ea3c6"/></g><rect x="90" y="130" width="140" height="40" rx="14" fill="#fff" stroke="#cfd8dc" stroke-width="3"/><text x="160" y="156" text-anchor="middle" font-size="16" font-weight="800" fill="#18764a">−12 litros</text>',
    tree:
      base +
      range(3)
        .map((i) => `<g transform="translate(${70 + i * 90} 150)"><rect x="-4" y="-50" width="8" height="50" fill="#7d6a4e"/><circle cx="0" cy="-60" r="26" fill="${['#9b59b6', '#f5c142', '#e0559a'][i]}"/></g>`)
        .join('') +
      `<g>${range(12)
        .map((i) => `<line x1="${(i * 29) % 320}" y1="${(i * 17) % 60}" x2="${((i * 29) % 320) - 6}" y2="${((i * 17) % 60) + 14}" stroke="#1ea3c6" stroke-width="2"/>`)
        .join('')}</g>`,
    bat: '<rect width="320" height="200" fill="#eaf1ff"/><rect x="70" y="60" width="160" height="80" rx="12" fill="none" stroke="#1d2426" stroke-width="6"/><rect x="232" y="84" width="14" height="32" rx="4" fill="#1d2426"/><rect x="80" y="70" width="112" height="60" rx="6" fill="#36d4e7"/><text x="150" y="108" text-anchor="middle" font-size="22" font-weight="800" fill="#0e3626">80 %</text>',
    curve:
      '<rect width="320" height="200" fill="#fff"/><path d="M40 160 H290 M40 160 V30" stroke="#5d6664" stroke-width="2"/><path d="M40 60 H200 Q230 60 250 110 T290 150" stroke="#1d5bc9" stroke-width="5" fill="none"/><line x1="200" y1="30" x2="200" y2="160" stroke="#cf3d84" stroke-dasharray="5 4" stroke-width="2"/><text x="200" y="24" text-anchor="middle" font-size="13" font-weight="700" fill="#cf3d84">80 %</text><text x="50" y="52" font-size="12" fill="#5d6664">potencia</text><text x="290" y="178" text-anchor="end" font-size="12" fill="#5d6664">batería</text>',
    share: `<rect width="320" height="200" fill="#6f6d68"/>${range(3)
      .map((i) => `<g><rect x="${40 + i * 90}" y="40" width="14" height="30" rx="3" fill="#2b3134"/><circle cx="${47 + i * 90}" cy="50" r="3" fill="#36d4e7"/><rect x="${30 + i * 90}" y="90" width="58" height="70" rx="12" fill="${['#e6e1d6', '#2f4f8f', '#cf3d84'][i]}"/></g>`)
      .join('')}<g><circle cx="160" cy="24" r="14" fill="#18764a"/><path d="M153 24 l5 5 9 -10" stroke="#fff" stroke-width="3" fill="none"/></g>`,
    sun: `<rect width="320" height="200" fill="#9fd3f0"/><circle cx="160" cy="60" r="30" fill="#ffe08a"/>${range(5)
      .map((i) => `<path d="M${60 + i * 42} 150 l38 0 l-6 -20 l-38 0z" fill="#1d5bc9" stroke="#9cc0ff"/>`)
      .join('')}<rect y="150" width="320" height="50" fill="#43a96a"/>`,
    dog:
      base +
      '<g transform="translate(110 0)"><ellipse cx="0" cy="150" rx="22" ry="11" fill="#b07a46"/><circle cx="20" cy="140" r="9" fill="#b07a46"/><rect x="-16" y="156" width="5" height="14" fill="#8a5a30"/><rect x="10" y="156" width="5" height="14" fill="#8a5a30"/><path d="M26 140 Q50 110 60 100" stroke="#c03a22" stroke-width="2" fill="none"/><circle cx="64" cy="70" r="8" fill="#6b4a32"/><rect x="58" y="78" width="12" height="40" rx="5" fill="#18764a"/><rect x="59" y="116" width="4" height="34" fill="#333"/><rect x="65" y="116" width="4" height="34" fill="#333"/></g>',
    vote: '<rect width="320" height="200" fill="#fdf3e4"/><rect x="110" y="70" width="100" height="90" rx="8" fill="#1d5bc9"/><rect x="130" y="64" width="60" height="8" rx="3" fill="#0e3a86"/><g><rect x="140" y="30" width="40" height="48" rx="4" fill="#fff" stroke="#cfd8dc"/><path d="M150 54 l7 7 13 -15" stroke="#18764a" stroke-width="4" fill="none"/></g><text x="160" y="124" text-anchor="middle" font-size="14" font-weight="800" fill="#fff">ASAMBLEA</text>',
  };
  return `<svg viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">${A[k] ?? base}</svg>`;
}
export const SCENES = ['plaza', 'bici', 'pool', 'night', 'trash', 'curichi', 'drop', 'tap', 'tree', 'bat', 'curve', 'share', 'sun', 'dog', 'vote'] as const;

export function Scene({ k, width, height, radius = 0 }: { k: string; width: number | `${number}%`; height: number | `${number}%`; radius?: number }) {
  return (
    <View style={{ width, height, borderRadius: radius, overflow: 'hidden' }}>
      <SvgXml xml={vidScene(k)} width="100%" height="100%" preserveAspectRatio="xMidYMid slice" />
    </View>
  );
}

/** Prototipo `WASTE` y `BINS` (juego «Separá la basura»). */
export const WASTE: [string, string, string][] = [
  ['Cáscara de plátano', 'org', '<path d="M30 80 C40 40 70 30 90 30 C80 50 60 80 30 80Z" fill="#f5c142"/><path d="M88 30 l6 -6" stroke="#7d5900" stroke-width="4"/>'],
  ['Botella de plástico', 'rec', '<rect x="44" y="34" width="32" height="62" rx="10" fill="#9fdcf0" stroke="#4aa8c8" stroke-width="3"/><rect x="52" y="22" width="16" height="14" rx="3" fill="#1d5bc9"/>'],
  ['Periódico', 'rec', '<rect x="26" y="34" width="68" height="52" fill="#f1efe8" stroke="#999" stroke-width="2"/><path d="M34 46h52M34 56h52M34 66h30" stroke="#999" stroke-width="3"/>'],
  ['Pila usada', 'pil', '<rect x="46" y="30" width="28" height="60" rx="5" fill="#2b3134"/><rect x="46" y="30" width="28" height="18" rx="5" fill="#c98f00"/><rect x="54" y="24" width="12" height="7" rx="2" fill="#999"/>'],
  ['Restos de comida', 'org', '<ellipse cx="60" cy="72" rx="38" ry="12" fill="#fff" stroke="#ccc" stroke-width="2"/><circle cx="48" cy="66" r="8" fill="#c0392b"/><circle cx="66" cy="64" r="7" fill="#27ae60"/><circle cx="76" cy="70" r="5" fill="#f39c12"/>'],
  ['Lata de refresco', 'rec', '<rect x="42" y="30" width="36" height="60" rx="6" fill="#c03a22"/><rect x="42" y="30" width="36" height="8" rx="3" fill="#bbb"/><rect x="42" y="82" width="36" height="8" rx="3" fill="#bbb"/>'],
  ['Vaso de plastoformo', 'no', '<path d="M38 34 h44 l-8 56 h-28z" fill="#fff" stroke="#bbb" stroke-width="3"/>'],
  ['Pañal usado', 'no', '<path d="M26 40 h68 c0 30 -14 44 -34 44 s-34 -14 -34 -44z" fill="#eef3ff" stroke="#b7c4e0" stroke-width="3"/>'],
  ['Celular viejo', 'pil', '<rect x="42" y="22" width="36" height="70" rx="7" fill="#2b3134"/><rect x="46" y="30" width="28" height="50" rx="3" fill="#7ea8ff"/>'],
];
export const BINS: [string, string, string][] = [
  ['org', 'Orgánico', '#18764a'],
  ['rec', 'Reciclable', '#1d5bc9'],
  ['no', 'No reciclable', '#5b6266'],
  ['pil', 'Pilas y electrónicos', '#c03a22'],
];

/** Chips del prototipo (`c-ok`, `c-wait`, `c-info`, `c-red`, `c-pink`). */
export function useChip() {
  const t = useTheme();
  return (kind: 'ok' | 'wait' | 'info' | 'red' | 'pink' | 'plain', label: string) => {
    const [bg, color] =
      kind === 'ok' ? [tint(t.green, 15), t.green] : kind === 'wait' ? [tint(t.sun, 20), t.waitInk] : kind === 'info' ? [tint(t.cyan, 15), t.cyan] : kind === 'red' ? [tint(t.red, 14), t.red] : kind === 'pink' ? [tint(t.pink, 15), t.pink] : [t.soft, t.ink];
    return <Pill label={label} bg={bg} color={color} style={{ alignSelf: 'center' }} />;
  };
}

/** Toast del prototipo `addPts`: «+N puntos de guardián · motivo». */
export function usePoints() {
  const toast = useToast();
  const qc = useQueryClient();
  return (r: PointsResult | undefined) => {
    if (!r || !r.added) return;
    toast(`+${r.added} puntos de guardián · ${r.why}`, 'star');
    qc.invalidateQueries({ queryKey: ['kids'] });
    if (r.newBadges.length) qc.invalidateQueries({ queryKey: ['notifications'] });
  };
}

/** Barra de avance `.prog`. */
export function Prog({ p, style }: { p: number; style?: object }) {
  const t = useTheme();
  return (
    <View style={[{ height: 6, backgroundColor: t.soft, borderRadius: 4, marginHorizontal: 16, marginTop: 10, overflow: 'hidden' }, style]}>
      <View style={{ height: '100%', width: `${Math.max(0, Math.min(1, p)) * 100}%`, backgroundColor: t.green }} />
    </View>
  );
}

export function Note({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[body(12), { color: t.mute, marginHorizontal: 20, marginTop: 12 }]}>{children}</Text>;
}
