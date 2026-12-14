# ADR 0003 — Una sola app móvil Expo con perfiles Residente y Guardia

**Estado:** aceptada · 14-12-2026

## Decisión
- App única en Expo (React Native) con Expo Router; la navegación cambia según el rol en el condominio activo.
- Se comparte con el panel web el paquete `@condominio360/shared` (tipos, enums, validaciones y cliente HTTP).
- Builds y publicación con EAS; notificaciones push con Expo (FCM/APNs).

## Motivos
- Un solo lenguaje (TypeScript) en API, web y móvil, y un solo contrato.
- Una publicación en tiendas en lugar de dos; la portería puede usar una tableta con la misma app.

## Consecuencias
- Si la portería requiere modo quiosco, se compila una variante `APP_VARIANT=guard` sin reescribir pantallas.
- La documentación anterior mencionaba Flutter; se reemplaza por Expo para compartir código con la web.
