ALTER TABLE "leads" ADD COLUMN "changed_at" timestamp (3) with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "leads" ALTER COLUMN "changed_at" DROP DEFAULT;--> statement-breakpoint
CREATE INDEX "leads_changed" ON "leads" USING btree ("changed_at","id");