-- Fase 11: categorías de Servicios pa' tu casa y pedidos de asistencia inmediata.
ALTER TABLE "ServiceCatalog" ADD COLUMN "category" TEXT NOT NULL DEFAULT 'hogar';
ALTER TABLE "ServiceRequest" ADD COLUMN "urgent" BOOLEAN NOT NULL DEFAULT false;

-- «Electricista y plomero» se reemplaza por ítems en tres categorías; «Paseo y baño de mascotas» pasa al
-- módulo Mascotas (fase 14). Se desactivan, no se borran: los pedidos viejos siguen apuntando a ellos.
UPDATE "ServiceCatalog" SET "active" = false
WHERE "name" IN ('Electricista y plomero', 'Paseo y baño de mascotas');

-- Ítems nuevos (precios de ejemplo; 0 = con cotización) en los condominios que ya tienen servicios.
INSERT INTO "ServiceCatalog" ("id", "condominiumId", "name", "provider", "priceCents", "unitLabel", "icon", "category", "sortOrder")
SELECT gen_random_uuid()::text, c."condominiumId", i.name, i.provider, i.price, i.unit_label, i.icon, i.category, i.ord
FROM (SELECT DISTINCT "condominiumId" FROM "ServiceCatalog") c
CROSS JOIN (VALUES
  ('Corte de luz o cortocircuito', 'ElectroSur Servicios', 0, 'con cotización', 'serv', 'asistencia_inmediata', 0),
  ('Fuga de agua', 'ElectroSur Servicios', 0, 'con cotización', 'serv', 'asistencia_inmediata', 1),
  ('Destape de cañerías', 'ElectroSur Servicios', 0, 'con cotización', 'serv', 'asistencia_inmediata', 2),
  ('Pintura de ambientes', 'Remodela SC', 0, 'con cotización', 'home', 'mantenimiento_look', 10),
  ('Cambio de luminarias', 'ElectroSur Servicios', 8000, 'por punto de luz', 'serv', 'mantenimiento_look', 11),
  ('Grifería y sanitarios', 'Remodela SC', 0, 'con cotización', 'home', 'mantenimiento_look', 12),
  ('Reparación de muebles', 'Carpintería Oriente', 0, 'con cotización', 'home', 'muebles_equipos', 20),
  ('Mantenimiento de aire acondicionado', 'Frío Cruceño', 25000, 'por equipo', 'serv', 'muebles_equipos', 21),
  ('Reparación de electrodomésticos', 'Técnico a Domicilio SC', 0, 'con cotización', 'box', 'muebles_equipos', 22)
) AS i(name, provider, price, unit_label, icon, category, ord);
