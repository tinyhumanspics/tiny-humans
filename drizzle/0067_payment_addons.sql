-- Owner, Dec 15: a receipt says what it's for. Each pay page keeps the add-ons it charged, by kind ({"extra_look":1}),
-- so extras the owner adds after a full payment get their own lines on Stripe ("Extra looks × 1", "Extra photos × 2")
-- instead of one "Added to your session" line. Null = not known (pages from before). Add-only, safe twice.
ALTER TABLE "booking_payments" ADD COLUMN IF NOT EXISTS "addons" jsonb;--> statement-breakpoint
ALTER TABLE "booking_topups" ADD COLUMN IF NOT EXISTS "addons" jsonb;
