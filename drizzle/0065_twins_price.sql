-- Owner, Dec 15: twins (each extra baby) cost $125 with 5 more edited photos and 30 more minutes, up from $75, so they
-- cost more than an extra look ($75 with 3 photos). Only bundles still at the old $75 change (a price the owner already
-- set in /admin -> Pricing stays). Bookings already made keep the price they booked at (booking_addons). Safe twice.
UPDATE "bundle_addons" SET "unit_price_cents" = 12500, "updated_at" = now()
WHERE "kind" = 'extra_baby' AND "unit_price_cents" = 7500;
