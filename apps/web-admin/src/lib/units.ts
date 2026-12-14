import type { Unit } from '@condominio360/shared';

/** Propietario que muestra el prototipo (`u.owner`): el titular principal, si no el primer propietario. */
export function ownerName(u: Unit) {
  const owners = u.residents.filter((r) => r.type === 'OWNER');
  return (owners.find((r) => r.isPrimary) ?? owners[0] ?? u.residents[0])?.fullName ?? '–';
}

/** `u.occ` del prototipo. */
export const occupation = (u: Unit) => (u.residents.some((r) => r.type === 'TENANT') ? 'Inquilino' : 'Propietario');

/** `unitOpts(t)` del prototipo: "C-07 · Nombre del propietario". */
export const unitLabel = (u: Unit) => `${u.code} · ${ownerName(u)}`;
