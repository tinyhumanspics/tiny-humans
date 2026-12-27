-- Owner, Dec 27: a second parent on a family's gallery ("we don't know if they live together or not"). They sign in with
-- their own email and get the gallery's emails (nothing about the appointment, address or phone). Both pick from one list,
-- or, with second_split, each has their own number of photos (second_pick_limit; the rest are the first parent's).
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "second_name" text;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "second_email" text;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "second_split" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "second_pick_limit" integer;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "second_emailed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "galleries" ADD COLUMN IF NOT EXISTS "second_email_error" text;--> statement-breakpoint
-- who chose each photo, and who bought extra photos: 'first' (who booked) or 'second'
ALTER TABLE "gallery_picks" ADD COLUMN IF NOT EXISTS "who" text DEFAULT 'first' NOT NULL;--> statement-breakpoint
ALTER TABLE "photo_extra_orders" ADD COLUMN IF NOT EXISTS "buyer" text DEFAULT 'first' NOT NULL;
