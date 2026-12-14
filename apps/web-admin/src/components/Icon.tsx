import { IC, type IconName } from './icons.generated';

export type { IconName };

/** Ícono del prototipo admin (`IC`). El trazo lo pone el CSS del contexto, igual que en el prototipo. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {IC[name]}
    </svg>
  );
}
