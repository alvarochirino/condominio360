-- Fase 4: los módulos pasan de 3 a los 7 contratables del prototipo.
-- Los condominios existentes conservan lo que ya usaban: se activan Comunidad, Pagos, Accesos,
-- Mantenimiento e Indicadores (antes incluidos en CORE).
INSERT INTO "CondominiumModule" ("id", "condominiumId", "key", "enabled", "updatedAt")
SELECT 'cm_' || md5(c."id" || k.key), c."id", k.key::"ModuleKey", true, CURRENT_TIMESTAMP
FROM "Condominium" c
CROSS JOIN (VALUES ('COMMUNITY'), ('PAY'), ('ACCESS'), ('FACILITY'), ('ANALYTICS')) AS k(key)
ON CONFLICT ("condominiumId", "key") DO NOTHING;

-- Sitio energético de ejemplo (el mismo que usaba el proveedor simulado de la fase 1) para los
-- condominios con SMART ENERGY activo. Valores de ejemplo, configurables (CLAUDE.md §6).
INSERT INTO "EnergySite" ("id", "condominiumId", "pvKwp", "bessKwh", "bessKw", "gridKw", "baseKw", "mode", "reservePct", "updatedAt")
SELECT 'es_' || md5(m."condominiumId"), m."condominiumId", 60, 100, 50, 80, 38, 'SOLAR', 30, CURRENT_TIMESTAMP
FROM "CondominiumModule" m
WHERE m."key" = 'SMART_ENERGY' AND m."enabled"
ON CONFLICT ("condominiumId") DO NOTHING;
