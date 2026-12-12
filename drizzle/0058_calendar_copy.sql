-- Owner, Dec 12: the booking calendar opens even when Outlook is slow or down. One row: the last good copy of the busy
-- times (start, end, event id). Add-only, safe to run twice.
CREATE TABLE IF NOT EXISTS "calendar_copy" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"busy" jsonb NOT NULL,
	"until_at" timestamp with time zone NOT NULL,
	"read_at" timestamp with time zone NOT NULL,
	CONSTRAINT "calendar_copy_single_row" CHECK ("calendar_copy"."id" = 1)
);
