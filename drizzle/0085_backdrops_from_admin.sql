-- Owner, Dec 27: some families text their backdrop instead of picking it on their page, so it can be picked for them in
-- Leads. Those picks are saved with source 'admin'. Safe to run twice.
-- destructive-ok: the source check is replaced to also allow 'admin'; no row or column is removed.
ALTER TABLE "booking_backdrops" DROP CONSTRAINT IF EXISTS "booking_backdrops_source_check";--> statement-breakpoint
ALTER TABLE "booking_backdrops" ADD CONSTRAINT "booking_backdrops_source_check" CHECK ("booking_backdrops"."source" in ('booking', 'family', 'admin'));
