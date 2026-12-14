/**
 * Tokens de diseño extraídos TAL CUAL de los prototipos aprobados:
 *  - docs/prototipos/admin-v0.1.html          → ADMIN_TOKENS (panel web)
 *  - docs/prototipos/app-residente-v0.3.html  → APP_TOKENS   (app móvil)
 * Los prototipos son la fuente de verdad. No cambiar valores sin cambiar antes el prototipo.
 * Tipografía: títulos "Plus Jakarta Sans" (500–800), texto "Inter" (400–700).
 */

export interface ThemePair {
  light: string;
  dark: string;
}

export const ADMIN_TOKENS = {
  bg: { light: '#fbfaf7', dark: '#0d1411' },
  panel: { light: '#ffffff', dark: '#141e1a' },
  soft: { light: '#efeee9', dark: '#1b2722' },
  line: { light: '#dcdad3', dark: '#2a3a33' },
  ink: { light: '#23292b', dark: '#e8eeeb' },
  mute: { light: '#5c6563', dark: '#9db0a8' },
  green: { light: '#1b7a4b', dark: '#43c383' },
  leaf: { light: '#0f3a29', dark: '#0a1f17' },
  blue: { light: '#1f5fcf', dark: '#76a3ff' },
  cyan: { light: '#07849a', dark: '#35d3e6' },
  sun: { light: '#c98f00', dark: '#f5c142' },
  red: { light: '#c23a22', dark: '#ff846d' },
  graph: { light: '#3b4245', dark: '#c9d1ce' },
} satisfies Record<string, ThemePair>;

export const APP_TOKENS = {
  bg: { light: '#f6f5ef', dark: '#0c1310' },
  card: { light: '#ffffff', dark: '#151f1a' },
  soft: { light: '#edece4', dark: '#1c2823' },
  line: { light: '#e3e1d8', dark: '#29382f' },
  ink: { light: '#1d2426', dark: '#eaf0ed' },
  mute: { light: '#5d6664', dark: '#9fb1a9' },
  green: { light: '#18764a', dark: '#45c587' },
  leaf: { light: '#0e3626', dark: '#0e3626' },
  blue: { light: '#1d5bc9', dark: '#7ea8ff' },
  cyan: { light: '#06839a', dark: '#36d4e7' },
  sun: { light: '#b88300', dark: '#f5c142' },
  red: { light: '#c03a22', dark: '#ff846d' },
  pink: { light: '#cf3d84', dark: '#f27db7' },
  stage: { light: '#d7e6db', dark: '#06100c' },
} satisfies Record<string, ThemePair>;

/** Sombra de tarjeta de la app: 0 8px 24px (leaf 8 % en claro, negro 40 % en oscuro). */
export const APP_SHADOW = { light: 'rgba(14,54,38,0.08)', dark: 'rgba(0,0,0,0.40)', offsetY: 8, blur: 24 };

export const FONTS = {
  heading: 'Plus Jakarta Sans',
  body: 'Inter',
  headingWeights: [500, 600, 700, 800],
  bodyWeights: [400, 500, 600, 700],
} as const;

/** Radios más usados en los prototipos. */
export const RADII = { sm: 10, md: 16, lg: 18, xl: 20, xxl: 22, pill: 999 } as const;

/** Colores de los packs tal como aparecen en la app (PACKS del prototipo). */
export const PACK_COLORS: Record<string, string> = {
  'Pack Moto': '#cf3d84',
  'Pack Auto': '#1d5bc9',
  'Pack Mediodía Solar': '#b88300',
};

/** Devuelve el mapa plano de un tema (claro u oscuro). */
export function resolveTokens<T extends Record<string, ThemePair>>(tokens: T, scheme: 'light' | 'dark') {
  return Object.fromEntries(Object.entries(tokens).map(([k, v]) => [k, v[scheme]])) as { [K in keyof T]: string };
}
