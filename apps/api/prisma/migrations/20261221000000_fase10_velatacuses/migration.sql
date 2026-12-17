-- Fase 10: «changos» pasa a «velatacuses» en los textos ya cargados (sólo palabras sueltas).
-- Los valores guardados de edad (`changuito`/`joven`) NO cambian; tampoco los consentimientos ya dados.
CREATE FUNCTION pg_temp.velatacu(t text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT regexp_replace(regexp_replace(regexp_replace(regexp_replace(t,
    '\mChangos\M', 'Velatacuses', 'g'),
    '\mchangos\M', 'velatacuses', 'g'),
    '\mChango\M', 'Velatacú', 'g'),
    '\mchango\M', 'velatacú', 'g')
$$;

UPDATE "KidsContent" SET "title" = pg_temp.velatacu("title"), "data" = pg_temp.velatacu("data"::text)::jsonb
WHERE "title" ~* '\mchangos?\M' OR "data"::text ~* '\mchangos?\M';

UPDATE "Announcement" SET "title" = pg_temp.velatacu("title"), "body" = pg_temp.velatacu("body")
WHERE "title" ~* '\mchangos?\M' OR "body" ~* '\mchangos?\M';

UPDATE "CommunityEvent" SET "title" = pg_temp.velatacu("title"), "place" = pg_temp.velatacu("place")
WHERE "title" ~* '\mchangos?\M' OR "place" ~* '\mchangos?\M';

UPDATE "CommonArea" SET "description" = pg_temp.velatacu("description"), "rules" = pg_temp.velatacu("rules")
WHERE "description" ~* '\mchangos?\M' OR "rules" ~* '\mchangos?\M';
