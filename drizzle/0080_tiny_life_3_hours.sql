-- Owner, Dec 20: Tiny Life at Home is up to 3 hours (was 4): the minutes (/book times and new bookings' calendar
-- events), the label, and the card's "Up to …" line in English and Spanish. Little Moments 1.5, Our Little Story 2.5
-- and Our Family Story 3.5 stay as 0075 set them. Bookings already made keep their time. Safe twice.
UPDATE "bundles" SET "duration_minutes" = 180, "duration_label" = 'Up to 3 hours', "updated_at" = now()
WHERE lower(btrim("name")) = 'tiny life at home';
--> statement-breakpoint
UPDATE "bundle_inclusions" AS i SET "text" = 'Up to 3 hours'
FROM "bundles" AS b
WHERE i."bundle_id" = b."id" AND lower(btrim(b."name")) = 'tiny life at home'
  AND i."text" ~* '^[[:space:]]*up to [0-9]+([.,][0-9]+)?[[:space:]]*(hour|hours|hr|hrs|minutes|mins|min)[.]?[[:space:]]*$';
--> statement-breakpoint
UPDATE "bundle_inclusion_translations" AS t SET "text" = 'Hasta 3 horas', "updated_at" = now()
FROM "bundles" AS b
WHERE t."bundle_id" = b."id" AND t."locale" = 'es' AND lower(btrim(b."name")) = 'tiny life at home'
  AND t."text" ~* '^[[:space:]]*hasta [0-9]+([.,][0-9]+)?[[:space:]]*(hora|horas|minutos|min)[.]?[[:space:]]*$';
