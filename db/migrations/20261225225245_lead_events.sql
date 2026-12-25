CREATE TABLE "lead_events" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"lead_id" uuid NOT NULL,
	"came_with_id" uuid NOT NULL,
	"called_with_id" uuid NOT NULL,
	"type" text NOT NULL,
	"key" text NOT NULL,
	"at" timestamp (3) with time zone NOT NULL,
	"title" text NOT NULL,
	"detail" text,
	"url" text,
	"created_at" timestamp (3) with time zone DEFAULT clock_timestamp() NOT NULL,
	CONSTRAINT "lead_events_title" CHECK (char_length("lead_events"."title") <= 120),
	CONSTRAINT "lead_events_detail" CHECK (char_length("lead_events"."detail") <= 500),
	CONSTRAINT "lead_events_url" CHECK ("lead_events"."url" ~ '^/(?![/\\])[^[:cntrl:]]*$')
);
--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "contacted_by" text;--> statement-breakpoint
ALTER TABLE "lead_events" ADD CONSTRAINT "lead_events_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_events" ADD CONSTRAINT "lead_events_came_with_id_leads_id_fk" FOREIGN KEY ("came_with_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lead_events_once" ON "lead_events" USING btree ("called_with_id","type","key");--> statement-breakpoint
CREATE INDEX "lead_events_newest" ON "lead_events" USING btree ("lead_id","created_at","id");--> statement-breakpoint
CREATE INDEX "lead_events_came_with" ON "lead_events" USING btree ("came_with_id");--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_contacted" CHECK (("leads"."contacted_at" is null) = ("leads"."contacted_by" is null));