import { ADMIN_TOKENS } from '@condominio360/shared';

/**
 * Genera las variables CSS del prototipo admin (--bg, --panel, …, --graph) desde ADMIN_TOKENS,
 * con light-dark() igual que docs/prototipos/admin-v0.1.html. Así los colores viven en un solo lugar.
 */
export function adminRootCss(): string {
  const vars = Object.entries(ADMIN_TOKENS)
    .map(([k, v]) => `--${k}:light-dark(${v.light},${v.dark})`)
    .join(';');
  return `:root{color-scheme:light dark;${vars}}`;
}

export function installAdminTheme(doc: Document = document): void {
  const id = 'c360-tokens';
  if (doc.getElementById(id)) return;
  const style = doc.createElement('style');
  style.id = id;
  style.textContent = adminRootCss();
  doc.head.prepend(style);
}
