-- Brief 09 (owner, Dec 4): a test family the owner makes in /admin → Settings to try the client gallery on the live
-- site with his own email (no money, no calendar event, no Meta), then deletes in Leads. Add-only, safe to run twice.
ALTER TABLE "bookings" ADD COLUMN IF NOT EXISTS "is_test" boolean DEFAULT false NOT NULL;
