import type { ModuleKey } from './enums';

/**
 * Paquete comercial según los módulos activos (prototipo admin, `t.pkg`): SMART COMMUNITY, SMART ENERGY,
 * SMART EV y SMART COMPLETE. Se deriva de los módulos: no hay un plan contratado aparte.
 */
export function packageLabel(modules: readonly ModuleKey[]): string {
  const ev = modules.includes('SMART_CHARGE');
  const en = modules.includes('SMART_ENERGY');
  if (ev && en) return 'SMART COMPLETE';
  if (en) return 'SMART ENERGY';
  if (ev) return 'SMART EV';
  return 'SMART COMMUNITY';
}

/** Nombre corto del condominio (prototipo `t.short`): «Condominio Toborochi» → «Toborochi». */
export function shortName(name: string): string {
  const rest = name.replace(/^(Condominio|Torre|Urbanización|Edificio|Residencial|Conjunto)\s+/i, '');
  return rest || name;
}
