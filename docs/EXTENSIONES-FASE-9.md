# Extensiones fases 9 a 15

Funciones nuevas aprobadas por el dueño del producto (17-12-2026) sobre la base cerrada en las fases 0–8
(`docs/PLAN-PARIDAD.md`). Reglas de diseño en `CLAUDE.md` §7.

## Decisiones confirmadas

| Tema | Decisión |
|---|---|
| Velatacuses | Singular «velatacú». Grupos «Velatacusito» (6–11, valor `changuito`) y «Velatacú grande» (12–17, valor `joven`) |
| Juego de principios | «Guardianes del monte» |
| Canal de videos | «La tele del velatacú»; proveedores YouTube, Vimeo y archivos propios (MP4) |
| Foto del paquete | Configurable por condominio (`settings.parcelPhotoRequired`), obligatoria por defecto |
| Emergencias | Bomberos 119, Policía 110, Ambulancia 118 (de ejemplo, editables); llamadas reales sin tono simulado |
| Mascotas | Módulo contratable `PETS`, dominio portado de KuraVet 0.3.0 (ADR 0004) |

## Fases

| Fase | Rama | Contenido | Depende de |
|---|---|---|---|
| 9 | `feat/fase-9-paqueteria-llamadas` | Paquetería con opciones y foto; contactos de emergencia con tono simulado | — |
| 10 | `feat/fase-10-velatacuses` | Renombre de changos a velatacuses | — |
| 11 | `feat/fase-11-servicios` | Categorías de servicios; sale paseo de mascotas | — |
| 12 | `feat/fase-12-ecoresidente` | Verde Toborochi con dos pestañas y EcoResidente | — |
| 13 | `feat/fase-13-velatacuses-juego-canal` | Guardianes del monte y La tele del velatacú | 10 |
| 14 | `feat/fase-14-mascotas` | Módulo Mascotas (dueño) portado de KuraVet | 11 |
| 15 | `feat/fase-15-navegacion` | Barra en dos filas con Cargar centrado | 9–14 |

## Fase 9 — Paquetería y llamadas
**Hecho:** —
**Pendiente:** todo

## Fase 10 — Velatacuses
**Hecho:** —
**Pendiente:** todo

## Fase 11 — Servicios por categoría
**Hecho:** —
**Pendiente:** todo

## Fase 12 — EcoResidente
**Hecho:** —
**Pendiente:** todo

## Fase 13 — Juego y canal
**Hecho:** —
**Pendiente:** todo

## Fase 14 — Mascotas
**Hecho:** —
**Pendiente:** todo

## Fase 15 — Navegación en dos filas
**Hecho:** —
**Pendiente:** todo
