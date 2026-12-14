import { useColorScheme } from 'react-native';

/** Identidad Santa Cruz de la Sierra: verde tropical, madera, hormigón claro, cielo y toborochi. */
const light = {
  bg: '#f4efe6',
  card: '#fffdf9',
  text: '#1d2420',
  textMuted: '#5b645f',
  border: '#ddd5c7',
  primary: '#1f4d3a',
  primarySoft: '#e3f0e8',
  accent: '#f2b84b',
  accentSoft: '#fff4dc',
  sky: '#5aa9d6',
  wood: '#a0703f',
  danger: '#c4472d',
  dangerSoft: '#fbe6e1',
  ok: '#2f7a55',
};

const dark: typeof light = {
  bg: '#0f1a14',
  card: '#17261d',
  text: '#eef2ec',
  textMuted: '#a5b1a9',
  border: '#2a3b31',
  primary: '#7fc8a0',
  primarySoft: '#1d3328',
  accent: '#f2b84b',
  accentSoft: '#3a2f17',
  sky: '#7cc0e6',
  wood: '#c99a69',
  danger: '#ef7d63',
  dangerSoft: '#3a1f19',
  ok: '#7fc8a0',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const radius = 16;
