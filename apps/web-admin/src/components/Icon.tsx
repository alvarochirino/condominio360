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

export type IconName = ProtoIcon | keyof typeof X;
const ALL = { ...IC, ...X } as Record<IconName, ReactElement>;

/** Ícono del prototipo admin (`IC`). El trazo lo pone el CSS del contexto, igual que en el prototipo. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {ALL[name]}
    </svg>
  );
}
