CREATE TABLE "lead_joins" (
	"lead_id" uuid PRIMARY KEY NOT NULL,
	"into_id" uuid NOT NULL,
	"joined_at" timestamp (3) with time zone DEFAULT clock_timestamp() NOT NULL,
	"status" text NOT NULL,
	"contacted_at" timestamp (3) with time zone,
	"contacted_by" text,
	"website" text,
	"has_no_website" boolean NOT NULL,
	"category" text,
	"country" text,
	"since_at" timestamp (3) with time zone,
	"since_by" text
);
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "merged_into_id" uuid;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "taken_apart_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "lead_joins" ADD CONSTRAINT "lead_joins_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_joins" ADD CONSTRAINT "lead_joins_into_id_leads_id_fk" FOREIGN KEY ("into_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_joins_into" ON "lead_joins" USING btree ("into_id");--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_merged_into_id_leads_id_fk" FOREIGN KEY ("merged_into_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_merged" ON "leads" USING btree ("merged_into_id") WHERE "leads"."merged_into_id" is not null;--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_not_into_itself" CHECK ("leads"."merged_into_id" <> "leads"."id");