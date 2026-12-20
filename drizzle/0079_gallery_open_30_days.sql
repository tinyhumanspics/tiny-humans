-- Owner, Dec 19: a delivered gallery stays open 30 days instead of 90, starting now, for galleries already delivered
-- too. Only galleries still on their first 90 days (never given "Open 30 more days") move: to 30 days after delivery,
-- but never sooner than 7 days from now, so every family still gets the "closes in 7 days" email first. Hours, not
-- days, so a time-zone change never shifts it. Safe twice: a moved gallery no longer matches.
UPDATE "galleries"
SET "closes_at" = GREATEST("delivered_at" + interval '720 hours', now() + interval '168 hours'), "closing_reminder_sent_at" = NULL, "updated_at" = now()
WHERE "stage" = 'final' AND "delivered_at" IS NOT NULL AND "closes_at" = "delivered_at" + interval '2160 hours';
