CREATE TABLE "lead_not_same" (
	"lead_id" uuid NOT NULL,
	"other_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lead_not_same_lead_id_other_id_pk" PRIMARY KEY("lead_id","other_id"),
	CONSTRAINT "lead_not_same_order" CHECK ("lead_not_same"."lead_id" < "lead_not_same"."other_id")
);
--> statement-breakpoint
ALTER TABLE "lead_not_same" ADD CONSTRAINT "lead_not_same_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_not_same" ADD CONSTRAINT "lead_not_same_other_id_leads_id_fk" FOREIGN KEY ("other_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_not_same_other" ON "lead_not_same" USING btree ("other_id");