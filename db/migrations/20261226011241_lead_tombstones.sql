CREATE TABLE "lead_tombstones" (
	"hash" text NOT NULL,
	"reason" text NOT NULL,
	"day" date DEFAULT current_date NOT NULL,
	CONSTRAINT "lead_tombstones_once" PRIMARY KEY("hash","reason"),
	CONSTRAINT "lead_tombstones_reason" CHECK ("lead_tombstones"."reason" in ('dismissed', 'deleted', 'on-request'))
);
--> statement-breakpoint
-- Added and removed, never changed: a request stays a request.
REVOKE UPDATE ON "lead_tombstones" FROM "app";
