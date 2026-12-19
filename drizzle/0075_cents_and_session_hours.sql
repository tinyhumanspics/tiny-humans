-- Owner, Dec 18: 1) the cents are back on a price after a % off ($349 at 10% off is $314.10, not $314): the % offers
-- that 0070 rounded down get their exact price again (the percent nearest the saving, as /admin reads it). Open "not
-- born yet" reservations keep the price they were given. 2) Session length: Little Moments 1.5 hours, Our Little Story
-- 2.5 hours, Our Family Story 3.5 hours, Tiny Life at Home 4 hours: the minutes (/book times), the label, and the card's
-- "Up to …" line in English and Spanish. Safe twice.
UPDATE "bundles" AS b SET "offer_price_cents" = m."exact", "updated_at" = now()
FROM (
  SELECT DISTINCT ON (x."id") x."id", round(x."regular_price_cents" * (100 - p) / 100.0)::int AS "exact"
  FROM "bundles" AS x CROSS JOIN generate_series(1, 90) AS p
  WHERE x."offer_price_cents" IS NOT NULL AND x."offer_price_cents" > 0 AND x."offer_price_cents" % 100 = 0
    AND floor(x."regular_price_cents" * (100 - p) / 10000.0)::int * 100 = x."offer_price_cents"
  ORDER BY x."id", abs(p - (1 - x."offer_price_cents"::numeric / x."regular_price_cents") * 100)
) AS m
WHERE b."id" = m."id" AND m."exact" <> b."offer_price_cents" AND m."exact" < b."regular_price_cents";
--> statement-breakpoint
UPDATE "bundles" AS b SET "duration_minutes" = v."minutes", "duration_label" = v."label", "updated_at" = now()
FROM (VALUES
  ('little moments', 90, 'Up to 1.5 hours'),
  ('our little story', 150, 'Up to 2.5 hours'),
  ('our family story', 210, 'Up to 3.5 hours'),
  ('tiny life at home', 240, 'Up to 4 hours')
) AS v("name", "minutes", "label")
WHERE lower(btrim(b."name")) = v."name";
--> statement-breakpoint
UPDATE "bundle_inclusions" AS i SET "text" = v."label"
FROM "bundles" AS b, (VALUES
  ('little moments', 'Up to 1.5 hours'),
  ('our little story', 'Up to 2.5 hours'),
  ('our family story', 'Up to 3.5 hours'),
  ('tiny life at home', 'Up to 4 hours')
) AS v("name", "label")
WHERE i."bundle_id" = b."id" AND lower(btrim(b."name")) = v."name"
  AND i."text" ~* '^[[:space:]]*up to [0-9]+([.,][0-9]+)?[[:space:]]*(hour|hours|hr|hrs|minutes|mins|min)[.]?[[:space:]]*$';
--> statement-breakpoint
UPDATE "bundle_inclusion_translations" AS t SET "text" = v."label", "updated_at" = now()
FROM "bundles" AS b, (VALUES
  ('little moments', 'Hasta 1.5 horas'),
  ('our little story', 'Hasta 2.5 horas'),
  ('our family story', 'Hasta 3.5 horas'),
  ('tiny life at home', 'Hasta 4 horas')
) AS v("name", "label")
WHERE t."bundle_id" = b."id" AND t."locale" = 'es' AND lower(btrim(b."name")) = v."name"
  AND t."text" ~* '^[[:space:]]*hasta [0-9]+([.,][0-9]+)?[[:space:]]*(hora|horas|minutos|min)[.]?[[:space:]]*$';
