-- Owner, Dec 29: every due date that's reserved goes on his Outlook calendar. This keeps its event, so it's added once
-- and comes off when the reservation is cancelled; null = not on the calendar (yet).
ALTER TABLE "due_date_reservations" ADD COLUMN IF NOT EXISTS "calendar_event_id" text;
