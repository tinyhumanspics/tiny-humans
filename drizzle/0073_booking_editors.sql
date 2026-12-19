-- Owner, Dec 18: he gives a family's photos to someone he added (his brother edits them): they see the family under
-- "To edit" and get an email. Removing the person or the booking removes it. Add-only, safe twice.
CREATE TABLE IF NOT EXISTS "booking_editors" (
  "booking_id" uuid PRIMARY KEY NOT NULL REFERENCES "bookings"("id") ON DELETE CASCADE,
  "person_id" uuid NOT NULL REFERENCES "admin_people"("id") ON DELETE CASCADE,
  "assigned_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "booking_editors_person_idx" ON "booking_editors" ("person_id");
