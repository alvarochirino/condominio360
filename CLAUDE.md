# CLAUDE.md — Reglas del proyecto CONDOMINIO 360 + SMART CHARGE

Leé este archivo completo antes de cualquier cambio. Respondé y escribí siempre en español rioplatense con
voseo y léxico camba en los textos de la app ("Cargá", "Pagá", "velatacuses", "pa’"), igual que los prototipos.

## 1. Fuente de verdad: los prototipos

| Prototipo | Archivo | Se implementa en |
|---|---|---|
| Plataforma administrativa v0.1 | `docs/prototipos/admin-v0.1.html` | `apps/web-admin` (panel web) + `apps/api` |
| App de copropietarios v0.3 | `docs/prototipos/app-residente-v0.3.html` | `apps/mobile` (perfil Residente) + `apps/api` |

Reglas obligatorias:
1. **La interfaz debe quedar idéntica al prototipo**: mismos textos, orden de secciones, íconos SVG,
   colores, tipografías, radios, sombras, espaciados, estados vacíos, toasts, hojas (bottom sheets) y modales.
   Antes de construir una pantalla, abrí el prototipo, ubicá su función de render (ej. `function render`,
   `renderNav`, `paySheet`, `carHtml`, `treeArt`) y copiá su estructura y su CSS.
2. **Los prototipos son HTML con datos simulados**; la implementación usa la API real. Toda acción del
   prototipo (botón, `data-a="..."`, `sheet(...)`) debe tener su endpoint real. Si no existe, se crea en la API
   con DTO validado, control de rol, filtro por `condominiumId`, auditoría y prueba.
3. **No inventes pantallas, campos ni textos** que no estén en el prototipo. Si algo del prototipo no puede
   hacerse real todavía (ej. cámaras, inversores Huawei), se implementa con la misma interfaz y un proveedor
   `simulado` detrás de una interfaz, marcado en `docs/PLAN-PARIDAD.md`.
4. Los tokens de diseño ya están extraídos en `packages/shared/src/design-tokens.ts` (`ADMIN_TOKENS`,
   `APP_TOKENS`, `FONTS`, `RADII`). Usalos; no escribas colores sueltos.
5. Los SVG ilustrados del prototipo (`heroSvg`, `treeArt`, `ringSvg`, `spaceSvg`, `slideArt`, íconos `IC`/`svgI`)
   se portan como componentes: en web como JSX, en móvil con `react-native-svg` (`SvgXml` o componentes).

## 2. Arquitectura (no cambiar sin ADR)

Ver `docs/ARQUITECTURA.md`. Monorepo npm workspaces:
- `apps/api` NestJS 11 + Prisma 6 + PostgreSQL. Módulos en `src/modules/<dominio>`. Guard global `AccessGuard`
  (JWT → condominio activo por `X-Condominium-Id` → `@Roles` → `@RequireModule`). Contexto con `@Ctx()`.
- `apps/ocpp-gateway` OCPP 1.6J. `apps/web-admin` React 19 + Vite. `apps/mobile` Expo SDK 54 + Expo Router.
- `packages/shared`: enums, tipos, validaciones Zod y cliente HTTP `createApiClient`. Todo endpoint nuevo
  se agrega también al cliente y a los tipos compartidos.
- Importes en **centavos de Bs** (`Int`), energía en **Wh** (`Int`). Fechas en UTC; mostrar en `America/La_Paz`.

## 3. Roles (equivalencias con el prototipo)

| Prototipo | Rol en el sistema | Dónde |
|---|---|---|
| Adm. corporativo (`role:'corp'`) | `ORG_ADMIN` / `SUPER_ADMIN` | Web: ve todos los condominios, Plataforma y comparación |
| Adm. local (`role:'local'`) | `ADMINISTRADOR` | Web: sólo su condominio |
| Contador | `CONTADOR` | Web: expensas y pagos |
| Técnico | `TECNICO` | Web: mantenimiento, EV, energía |
| Guardia | `GUARDIA` | App perfil Guardia |
| Copropietario / inquilino | `RESIDENTE` | App perfil Residente |

## 4. Cómo trabajar

- Una fase de `docs/PLAN-PARIDAD.md` por rama (`feat/fase-N-...`) y por PR. Marcá en el plan lo terminado.
- Cambios de base de datos: editar `apps/api/prisma/schema.prisma` y crear migración con
  `npm run db:migrate -- --name <cambio>`. Nunca editar una migración ya publicada.
- Datos de demostración: ampliar `apps/api/prisma/seed.ts` con los mismos datos del prototipo
  (unidades, áreas, packs, publicaciones, árboles, videos, etc.).

## 5. Verificación obligatoria antes de cada commit

```bash
npm run build:shared
npm run build -w @condominio360/api && npm test -w @condominio360/api
npm run build -w @condominio360/web-admin
npm run typecheck -w @condominio360/mobile
node scripts/smoke-test.mjs            # con API + gateway + simulador levantados
node scripts/compare-screens.mjs       # captura prototipo vs implementación (fase 0 lo crea)
```
Una pantalla se da por terminada sólo cuando su captura y la del prototipo coinciden a simple vista en
claro y en oscuro, y su flujo funciona contra la API.

## 6. Valores que no se presentan como definitivos

Tarifas (Bs 1,80/kWh; solar Bs 1,50/kWh 10–15 h), precios de packs, alquileres, recargo por mora, factor de
emisión (0,45 kg CO₂/kWh) y factores de captura por especie son de ejemplo y configurables. La captura de
carbono de Verde Toborochi **no** es un crédito de carbono verificado y la interfaz no debe decir que lo es.
El contenido infantil requiere consentimiento del adulto responsable.

## 7. Extensiones aprobadas (fases 9–15)

Las funciones de `docs/EXTENSIONES-FASE-9.md` **no están en los prototipos y están aprobadas por el dueño del
producto**. Para ellas no aplica la regla 1.3: se diseñan con los mismos tokens (`design-tokens.ts`), los
componentes de `apps/mobile/src/kit.tsx` y `src/ui.tsx`, hojas, toasts, voseo y léxico camba, para que se
vean como parte del prototipo. Todo lo demás sigue igual: seguridad, roles, filtro por `condominiumId`,
auditoría, importes en centavos, pruebas, cliente compartido y la verificación del §5.

- Velatacuses reemplaza a «changos» en los textos (singular «velatacú»; grupos «Velatacusito» 6–11 y
  «Velatacú grande» 12–17). Los valores guardados `changuito`/`joven` no cambian.
- El módulo Mascotas porta el dominio del dueño de KuraVet 0.3.0 (ver `docs/adr/0004-modulo-mascotas.md`).
