import type { ModuleKey } from './enums';

/**
 * Nombre comercial del paquete según los módulos activos, como lo muestra el prototipo admin (`t.pkg`):
 * con SMART CHARGE y SMART ENERGY → "SMART COMPLETE"; sólo el núcleo → "SMART COMMUNITY";
 * en otro caso, "SMART COMMUNITY + <módulos extra>". Se reemplaza por el plan contratado en la fase 4 (W10).
 */
export function packageLabel(modules: readonly ModuleKey[]): string {
  const ev = modules.includes('SMART_CHARGE');
  const en = modules.includes('SMART_ENERGY');
  if (ev && en) return 'SMART COMPLETE';
  const extra = [ev && 'SMART CHARGE', en && 'SMART ENERGY'].filter(Boolean);
  return extra.length ? `SMART COMMUNITY + ${extra.join(' + ')}` : 'SMART COMMUNITY';
}
