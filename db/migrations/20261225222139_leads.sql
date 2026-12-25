CREATE TABLE "lead_keys" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"lead_id" uuid NOT NULL,
	"came_with_id" uuid NOT NULL,
	"type" text NOT NULL,
	"value" text NOT NULL,
	"is_identity" boolean NOT NULL,
	CONSTRAINT "lead_keys_type" CHECK ("lead_keys"."type" in ('domain', 'page', 'email', 'profile', 'board', 'name'))
);
--> statement-breakpoint
CREATE TABLE "lead_sightings" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"lead_id" uuid NOT NULL,
	"came_with_id" uuid NOT NULL,
	"source_id" text NOT NULL,
	"item_id" text NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"website" text,
	"email" text,
	"profile" jsonb,
	"country" text,
	"category" text,
	"title" text,
	"text" text,
	"url" text,
	"posted_at" timestamp (3) with time zone,
	"facts" jsonb NOT NULL,
	"first_seen_at" timestamp (3) with time zone NOT NULL,
	"last_seen_at" timestamp (3) with time zone NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lead_sightings_kind" CHECK ("lead_sightings"."kind" in ('business', 'person')),
	CONSTRAINT "lead_sightings_facts" CHECK (jsonb_typeof("lead_sightings"."facts") = 'object')
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"kind" text NOT NULL,
	"name" text NOT NULL,
	"website" text,
	"category" text,
	"country" text,
	"status" text DEFAULT 'new' NOT NULL,
	"contacted_at" timestamp (3) with time zone,
	"last_seen_at" timestamp (3) with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "leads_kind" CHECK ("leads"."kind" in ('business', 'person')),
	CONSTRAINT "leads_status" CHECK ("leads"."status" in ('new', 'saved', 'contacted', 'talking', 'won', 'lost', 'dismissed'))
);
--> statement-breakpoint
ALTER TABLE "lead_keys" ADD CONSTRAINT "lead_keys_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_keys" ADD CONSTRAINT "lead_keys_came_with_id_leads_id_fk" FOREIGN KEY ("came_with_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_sightings" ADD CONSTRAINT "lead_sightings_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_sightings" ADD CONSTRAINT "lead_sightings_came_with_id_leads_id_fk" FOREIGN KEY ("came_with_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "lead_keys_one_lead" ON "lead_keys" USING btree ("type","value") WHERE "lead_keys"."is_identity";--> statement-breakpoint
CREATE UNIQUE INDEX "lead_keys_once" ON "lead_keys" USING btree ("came_with_id","type","value");--> statement-breakpoint
CREATE INDEX "lead_keys_value" ON "lead_keys" USING btree ("type","value");--> statement-breakpoint
CREATE INDEX "lead_keys_lead" ON "lead_keys" USING btree ("lead_id");--> statement-breakpoint
CREATE UNIQUE INDEX "lead_sightings_item" ON "lead_sightings" USING btree ("source_id","item_id");--> statement-breakpoint
CREATE INDEX "lead_sightings_newest" ON "lead_sightings" USING btree ("lead_id","created_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "lead_sightings_came_with" ON "lead_sightings" USING btree ("came_with_id");