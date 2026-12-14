# ADR 0001 — Monolito modular + gateway OCPP separado

**Estado:** aceptada · 14-12-2026

## Contexto
La plataforma debe atender decenas de condominios al inicio, con un equipo pequeño, y conectar cargadores
que mantienen WebSockets persistentes con un protocolo propio (OCPP).

## Decisión
- Una sola API (NestJS) con módulos de dominio independientes y un único esquema PostgreSQL.
- El tráfico OCPP vive en un servicio aparte (`ocpp-gateway`) que se comunica con la API por HTTP interno
  autenticado con una clave compartida.

## Consecuencias
- Despliegue y operación simples (dos contenedores de aplicación + base de datos).
- Reiniciar o actualizar la API no desconecta a los cargadores.
- Si un dominio crece (por ejemplo, finanzas o SMART CHARGE), puede extraerse a un servicio propio sin
  cambiar el contrato público.
