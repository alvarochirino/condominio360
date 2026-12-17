import type { ReactElement } from 'react';
import { IC, type IconName as ProtoIcon } from './icons.generated';

/** Íconos de las extensiones aprobadas (fases 9–15), con el mismo trazo que `IC` del prototipo. */
const X = {
  mascotas: (
    <>
      <circle cx="6.5" cy="10" r="1.8" />
      <circle cx="10" cy="6" r="1.8" />
      <circle cx="14" cy="6" r="1.8" />
      <circle cx="17.5" cy="10" r="1.8" />
      <path d="M12 11.5c-2.6 0-5 2.9-5 5.4 0 1.6 1.2 2.6 2.7 2.6 1 0 1.5-.5 2.3-.5s1.3.5 2.3.5c1.5 0 2.7-1 2.7-2.6 0-2.5-2.4-5.4-5-5.4z" />
    </>
  ),
};

/**
 * Íconos del menú lateral: trazo uniforme de 1.75, puntas y uniones redondeadas, un ícono distinto por
 * sección (antes Publicaciones/Copropietarios y Plataforma/Configuración repetían el mismo).
 */
const NAV_IC = {
  'n-control': (
    <>
      <rect x="3" y="3" width="7.5" height="9" rx="1.6" />
      <rect x="13.5" y="3" width="7.5" height="5" rx="1.6" />
      <rect x="13.5" y="11" width="7.5" height="10" rx="1.6" />
      <rect x="3" y="15" width="7.5" height="6" rx="1.6" />
    </>
  ),
  'n-owners': (
    <>
      <circle cx="9" cy="8" r="3.4" />
      <path d="M2.8 20c.6-3.4 3.1-5.4 6.2-5.4s5.6 2 6.2 5.4" />
      <path d="M15.5 4.9a3.3 3.3 0 0 1 0 6.3M17.4 14.8c2 .6 3.4 2.4 3.8 5.2" />
    </>
  ),
  'n-finance': (
    <>
      <path d="M5 3.5h14v17l-2.4-1.5-2.3 1.5-2.3-1.5-2.3 1.5-2.3-1.5L5 20.5z" />
      <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4" />
    </>
  ),
  'n-areas': (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2.2" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
      <path d="m9.3 15 1.9 1.8 3.6-3.6" />
    </>
  ),
  'n-access': (
    <>
      <path d="M12 3 4.5 6v5.6c0 4.4 3.2 8.2 7.5 9.4 4.3-1.2 7.5-5 7.5-9.4V6z" />
      <path d="m8.8 12.2 2.2 2.2 4.3-4.4" />
    </>
  ),
  'n-ev': (
    <>
      <path d="M5 21V5.5A2.5 2.5 0 0 1 7.5 3h5A2.5 2.5 0 0 1 15 5.5V21M3.5 21h13" />
      <path d="m10.6 7.5-2 3.5h2.8l-2 3.5" />
      <path d="M15 9.5h1.6a1.9 1.9 0 0 1 1.9 1.9v4.4a1.4 1.4 0 0 0 2.8 0V8.5L18.5 6" />
    </>
  ),
  'n-energy': (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
    </>
  ),
  'n-maint': (
    <path d="M14.7 6.3a4 4 0 0 0-5.2 5.2l-6 6a1.9 1.9 0 0 0 2.7 2.7l6-6a4 4 0 0 0 5.2-5.2l-2.5 2.5-2.4-.4-.4-2.4z" />
  ),
  'n-analytics': (
    <>
      <path d="M3.5 3.5v17h17" />
      <path d="M8 16v-4M12 16V8M16 16v-6.5M20 16V6" />
    </>
  ),
  'n-pets': X.mascotas,
  'n-platform': (
    <>
      <path d="M4 21V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V21M14 10h4.5a1.5 1.5 0 0 1 1.5 1.5V21M2.5 21h19" />
      <path d="M7.5 8h3M7.5 11.5h3M7.5 15h3M17 14h.01M17 17.5h.01" />
    </>
  ),
  'n-posts': (
    <>
      <path d="M3.5 10v4a1 1 0 0 0 1 1H7l6.5 4V5L7 9H4.5a1 1 0 0 0-1 1z" />
      <path d="M17 8.5a5 5 0 0 1 0 7M19.5 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  'n-settings': (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.2a2 2 0 0 1-4 0v-.1a1.6 1.6 0 0 0-2.7-1.2l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7h-.2a2 2 0 0 1 0-4h.1a1.6 1.6 0 0 0 1.2-2.7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 .9-1.5v-.2a2 2 0 0 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.7-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1h.2a2 2 0 0 1 0 4h-.1a1.6 1.6 0 0 0-1.5.9z" />
    </>
  ),
  eye: (
    <>
      <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  'eye-off': (
    <>
      <path d="M10.6 5.6A9.6 9.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16.6 16.6 0 0 1-2.4 3.2M6.6 6.6C3.9 8.4 2.5 12 2.5 12s3.5 6.5 9.5 6.5a9.3 9.3 0 0 0 5.4-1.6" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2M3 3l18 18" />
    </>
  ),
};

export type IconName = ProtoIcon | keyof typeof X | keyof typeof NAV_IC;
const ALL = { ...IC, ...X, ...NAV_IC } as Record<IconName, ReactElement>;

/** Ícono del prototipo admin (`IC`). El trazo lo pone el CSS del contexto, igual que en el prototipo. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {ALL[name]}
    </svg>
  );
}
