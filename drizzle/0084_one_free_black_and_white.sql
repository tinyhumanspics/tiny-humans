-- Owner, Dec 26: 1 black and white photo comes free (was 3), then the same price each. The number stays in /admin →
-- Pricing → Photo extras. A family keeps the number from when they first sent their picks (galleries.bw_free; null =
-- not sent yet, so today's number), so a change here never charges them for photos that were free: the ones who
-- already sent theirs keep 3.
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "bw_free" integer;--> statement-breakpoint
UPDATE "galleries" SET "bw_free" = 3 WHERE "picks_sent_at" IS NOT NULL AND "bw_free" IS NULL;--> statement-breakpoint
ALTER TABLE "photo_extras_settings" ALTER COLUMN "bw_free" SET DEFAULT 1;--> statement-breakpoint
UPDATE "photo_extras_settings" SET "bw_free" = 1, "updated_at" = now() WHERE "bw_free" > 1;
