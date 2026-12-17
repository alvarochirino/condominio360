# ADR 0004 — Módulo de mascotas portado de KuraVet

**Estado:** aceptada · 17-12-2026

## Contexto
El residente necesita registrar sus mascotas y usar servicios para ellas (paseo, baño y corte, hospedaje,
transporte), llevar su carnet de vacunas y tratamientos, y tener a mano veterinarias de emergencia.
KuraVet 0.3.0 ya resuelve el lado del dueño de mascota, pero con otra arquitectura (Fastify + SQL con RLS por
clínica, interfaz sin framework, acceso del dueño por código SMS).

## Decisión
- Se porta el **dominio del dueño** de KuraVet (modelo de datos y reglas de negocio) a NestJS + Prisma en
  `apps/api/src/modules/pets`. No se copia código ni se usa la API o la base de KuraVet.
  La referencia se lee de `referencias/kuravet-0.3.0/` (fuera de git, sólo lectura).
- Multi-tenencia igual que el resto: toda tabla lleva `condominiumId`; la mascota pertenece a una unidad.
- Acceso con el JWT del residente; no hay código SMS.
- Nuevo `ModuleKey` `PETS`, activable por condominio desde Plataforma.
- Reglas que se conservan: el precio lo calcula la API; los cambios de estado siguen una máquina de estados
  (otro paso → 409); una emergencia nunca espera un pago; la dosis se marca desde 2 h antes; la ficha de
  salud la ven sólo la unidad y administración (portería ve nombre, especie, color y foto).

## Consecuencias
- Tienda, teleconsulta, laboratorio, seguros y citas con clínica quedan fuera.
- La veterinaria del condominio será una fase futura sobre este mismo módulo (rol y vistas nuevas).
