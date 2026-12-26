CREATE TABLE "lead_not_same" (
	"lead_id" uuid NOT NULL,
	"other_id" uuid NOT NULL,
	"came_with_id" uuid NOT NULL,
	"other_came_with_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "lead_not_same_once" PRIMARY KEY("came_with_id","other_came_with_id"),
	CONSTRAINT "lead_not_same_order" CHECK ("lead_not_same"."came_with_id" < "lead_not_same"."other_came_with_id")
);
--> statement-breakpoint
ALTER TABLE "lead_not_same" ADD CONSTRAINT "lead_not_same_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_not_same" ADD CONSTRAINT "lead_not_same_other_id_leads_id_fk" FOREIGN KEY ("other_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_not_same" ADD CONSTRAINT "lead_not_same_came_with_id_leads_id_fk" FOREIGN KEY ("came_with_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_not_same" ADD CONSTRAINT "lead_not_same_other_came_with_id_leads_id_fk" FOREIGN KEY ("other_came_with_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "lead_not_same_pair" ON "lead_not_same" USING btree ("lead_id","other_id");--> statement-breakpoint
CREATE INDEX "lead_not_same_other" ON "lead_not_same" USING btree ("other_id");--> statement-breakpoint
CREATE INDEX "lead_not_same_other_came_with" ON "lead_not_same" USING btree ("other_came_with_id");