# ADR 0002 — Multi-tenencia por fila y módulos activables

**Estado:** aceptada · 14-12-2026

## Decisión
- Toda tabla de negocio lleva `condominiumId`. El guard global (`AccessGuard`) resuelve el condominio activo
  desde la cabecera `X-Condominium-Id`, verifica la membresía y arma el contexto (roles, unidades, módulos).
- Los servicios siempre filtran por `ctx.condominiumId`; los residentes además quedan limitados a sus unidades.
- Los módulos (`CORE`, `SMART_CHARGE`, `SMART_ENERGY`) se activan por condominio en `CondominiumModule`;
  `@RequireModule()` bloquea la API y las apps ocultan el menú.

## Alternativas descartadas
- Una base de datos por condominio: aislamiento mayor pero costo operativo alto para la escala inicial.
- Row Level Security de PostgreSQL: se puede sumar más adelante como defensa adicional.
