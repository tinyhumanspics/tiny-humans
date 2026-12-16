-- Owner, Dec 16 (Layout A): the To do list. The owner's own to-dos, and the automatic to-dos ticked by hand (the
-- automatic ones themselves are worked out from the bookings, nothing is copied). An own to-do with a day also gets
-- an Outlook event (calendar_event_id). Add-only, safe to run twice.
CREATE TABLE IF NOT EXISTS "owner_todos" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"title" text NOT NULL,
	"due_on" date,
	"due_time" text,
	"calendar_event_id" text,
	"done_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "todo_ticks" (
	"key" text PRIMARY KEY NOT NULL,
	"title" text NOT NULL,
	"ticked_at" timestamp with time zone DEFAULT now() NOT NULL
);
