ALTER TABLE "bookings" ADD COLUMN "family_name" text;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "party_size" integer;--> statement-breakpoint
ALTER TABLE "bookings" ADD COLUMN "party_groups" text[];