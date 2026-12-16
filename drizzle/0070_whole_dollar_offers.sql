-- Owner, Dec 16: a price after a saving is whole dollars, rounded down ($449 at 10% off is $404, never $404.10), so
-- families don't read the cents as a higher price. The code now rounds every new offer, discount code and quote; this
-- rounds the offer prices already saved with cents, and the price kept for open "not born yet" reservations (down, so
-- in the family's favor). Bookings keep the price they booked at. Safe twice.
UPDATE "bundles" SET "offer_price_cents" = ("offer_price_cents" / 100) * 100, "updated_at" = now()
WHERE "offer_price_cents" % 100 <> 0 AND "offer_price_cents" >= 100;
--> statement-breakpoint
UPDATE "due_date_reservations" SET "bundle_price_cents" = ("bundle_price_cents" / 100) * 100, "updated_at" = now()
WHERE "bundle_price_cents" % 100 <> 0 AND "bundle_price_cents" >= 100 AND "status" IN ('pending', 'reserved', 'scheduling');
