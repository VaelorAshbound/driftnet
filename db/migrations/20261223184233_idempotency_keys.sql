CREATE TABLE "idempotency_keys" (
	"scope" text NOT NULL,
	"key" text NOT NULL,
	"payload_hash" text NOT NULL,
	"state" text DEFAULT 'in-flight' NOT NULL,
	"result" jsonb,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "idempotency_keys_scope_key_pk" PRIMARY KEY("scope","key"),
	CONSTRAINT "idempotency_keys_state" CHECK ("idempotency_keys"."state" in ('in-flight', 'done'))
);
--> statement-breakpoint
-- By hand: the app may read which migrations ran, never change it. (Every
-- table the owner makes gives it all four rights, this list included.)
REVOKE INSERT, UPDATE, DELETE ON "_void_migrations" FROM "app";
