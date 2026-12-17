-- Fase 14: Mascotas queda activo en los condominios que ya usan Comunidad (se puede apagar en Plataforma).
-- Va en una migración aparte porque el valor nuevo del enum no se puede usar en la misma transacción.
INSERT INTO "CondominiumModule" ("id", "condominiumId", "key", "enabled", "updatedAt")
SELECT 'pets_' || substr(md5(c."condominiumId"), 1, 20), c."condominiumId", 'PETS', true, now()
FROM "CondominiumModule" c
WHERE c."key" = 'COMMUNITY' AND c."enabled" = true
ON CONFLICT ("condominiumId", "key") DO NOTHING;
