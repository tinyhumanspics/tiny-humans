-- Owner, Dec 15: extras added after a booking was paid in full (an extra look at the shoot after they paid). The same
-- pay link charges just what was added; each such payment is a row here, so booking_payments keeps the first payment.
-- Add-only, safe to run twice.
CREATE TABLE IF NOT EXISTS "booking_topups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"booking_id" uuid NOT NULL,
	"amount_cents" integer NOT NULL,
	"status" text DEFAULT 'open' NOT NULL,
	"stripe_session_id" text NOT NULL,
	"stripe_payment_intent" text,
	"paid_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "booking_topups_booking_id_bookings_id_fk" FOREIGN KEY ("booking_id") REFERENCES "public"."bookings"("id") ON DELETE cascade ON UPDATE no action,
	CONSTRAINT "booking_topups_status_check" CHECK ("booking_topups"."status" in ('open', 'paid')),
	CONSTRAINT "booking_topups_amount_check" CHECK ("booking_topups"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "booking_topups_session_idx" ON "booking_topups" USING btree ("stripe_session_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "booking_topups_booking_idx" ON "booking_topups" USING btree ("booking_id");
