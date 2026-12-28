-- Owner, Dec 27: a family that left the "You can share my review" box empty and then told the owner it's OK. The owner
-- marks it on their card (consent_public turns on) and this keeps when; null = the family ticked the box themselves.
ALTER TABLE "reviews" ADD COLUMN IF NOT EXISTS "owner_ok_at" timestamp with time zone;
