import { Platform, useColorScheme, type TextStyle, type ViewStyle } from 'react-native';
import { APP_SHADOW, APP_TOKENS, RADII, resolveTokens } from '@condominio360/shared';

/**
 * Tema de la app = variables CSS de docs/prototipos/app-residente-v0.3.html, tomadas de APP_TOKENS.
 * `color-mix(in srgb, X N%, transparent)` del prototipo se traduce con `tint(X, N)`.
 */

/** Equivale a color-mix(in srgb, <hex> <pct>%, transparent): mismo color con alfa. */
export function tint(hex: string, pct: number): string {
  const a = Math.round((pct / 100) * 255).toString(16).padStart(2, '0');
  return `${hex.slice(0, 7)}${a}`;
}

function build(scheme: 'light' | 'dark') {
  const c = resolveTokens(APP_TOKENS, scheme);
  const dark = scheme === 'dark';
  return {
    scheme,
    ...c,
    /** --shadow: 0 8px 24px (leaf 8 % / negro 40 %). */
    shadow: {
      shadowColor: dark ? '#000000' : c.leaf,
      shadowOpacity: dark ? 0.4 : 0.08,
      shadowRadius: APP_SHADOW.blur / 2,
      shadowOffset: { width: 0, height: APP_SHADOW.offsetY },
      elevation: 6,
      ...(Platform.OS === 'web' ? { boxShadow: `0 ${APP_SHADOW.offsetY}px ${APP_SHADOW.blur}px ${dark ? APP_SHADOW.dark : APP_SHADOW.light}` } : {}),
    } as ViewStyle,
    /** Texto de chips de espera: light-dark(#7d5900, var(--sun)). */
    waitInk: dark ? c.sun : '#7d5900',

    // ---- Alias de transición para pantallas aún no rehechas (fases 5–7). No usar en código nuevo. ----
    text: c.ink,
    textMuted: c.mute,
    border: c.line,
    primary: c.green,
    primarySoft: tint(c.green, 15),
    accent: c.sun,
    accentSoft: tint(c.sun, 20),
    sky: c.cyan,
    wood: c.sun,
    danger: c.red,
    dangerSoft: tint(c.red, 14),
    ok: c.green,
  };
}

const light = build('light');
const dark = build('dark');
export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

/** Radio de tarjeta del prototipo (.card 22px). */
export const radius = RADII.xxl;

/**
 * Familias cargadas en app/_layout.tsx. En React Native cada peso es una familia distinta:
 * títulos Plus Jakarta Sans 500–800, texto Inter 400–700 (igual que el prototipo).
 */
export const FONT_FILES = {
  heading: { 500: 'PlusJakartaSans_500Medium', 600: 'PlusJakartaSans_600SemiBold', 700: 'PlusJakartaSans_700Bold', 800: 'PlusJakartaSans_800ExtraBold' },
  body: { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold', 700: 'Inter_700Bold' },
} as const;

/** `font: <peso> <tamaño> "Plus Jakarta Sans"` con letter-spacing -.02em de h1/h2/h3. */
export function heading(size: number, weight: 500 | 600 | 700 | 800 = 700, ls = -0.02): TextStyle {
  return { fontFamily: FONT_FILES.heading[weight], fontSize: size, letterSpacing: ls * size };
}

/** Texto Inter. */
export function body(size = 15, weight: 400 | 500 | 600 | 700 = 400): TextStyle {
  return { fontFamily: FONT_FILES.body[weight], fontSize: size };
}
