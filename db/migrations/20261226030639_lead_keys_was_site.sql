ALTER TABLE "lead_keys" ADD COLUMN "was_site" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Until now a site is known by being what a lead is recognised by. One that the
-- owner had corrected before stays unknown: no lead is older than this module.
UPDATE "lead_keys" SET "was_site" = true WHERE "type" = 'page' OR ("type" = 'domain' AND "is_identity");
