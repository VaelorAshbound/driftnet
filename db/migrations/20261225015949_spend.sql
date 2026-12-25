CREATE TABLE "spend_entries" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"service" text NOT NULL,
	"task" text,
	"key" text NOT NULL,
	"status" text NOT NULL,
	"micros" bigint NOT NULL,
	"model" text,
	"input_tokens" integer,
	"output_tokens" integer,
	"input_hash" text,
	"answer" jsonb,
	"note" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"settled_at" timestamp (3) with time zone,
	CONSTRAINT "spend_entries_service" CHECK ("spend_entries"."service" in ('openrouter', 'browser-run', 'email', 'neon', 'other')),
	CONSTRAINT "spend_entries_status" CHECK ("spend_entries"."status" in ('held', 'unknown', 'settled')),
	CONSTRAINT "spend_entries_micros" CHECK ("spend_entries"."micros" >= 0)
);
--> statement-breakpoint
ALTER TABLE "settings" DROP CONSTRAINT "settings_section";--> statement-breakpoint
CREATE INDEX "spend_entries_created_at" ON "spend_entries" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "spend_entries_task_key" ON "spend_entries" USING btree ("task","key");--> statement-breakpoint
CREATE UNIQUE INDEX "spend_entries_one_held" ON "spend_entries" USING btree ("task","key") WHERE "spend_entries"."status" = 'held';--> statement-breakpoint
CREATE UNIQUE INDEX "spend_entries_one_bill" ON "spend_entries" USING btree ("service","key") WHERE "spend_entries"."task" is null;--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_section" CHECK ("settings"."section" in ('identity', 'company', 'offers', 'goals', 'schedule', 'legal', 'notifications', 'spend'));--> statement-breakpoint
-- Looks and sets aside in one trip (ADR 0012): the lock is never held while
-- the network is slow. Who waits for it sees what the one before wrote, as
-- each statement of a volatile function looks anew.
CREATE FUNCTION "spend_reserve"(
	asked_task text,
	asked_key text,
	asked_hash text,
	asked_model text,
	worst bigint,
	month_cap bigint,
	-- Null: only the month's.
	task_cap bigint,
	asked_at timestamptz,
	month_start timestamptz,
	-- A call held since before then has died.
	lost_before timestamptz
) RETURNS TABLE (outcome text, entry uuid, kept jsonb)
LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
	last spend_entries%ROWTYPE;
	month_spent bigint;
	task_spent bigint;
BEGIN
	PERFORM pg_advisory_xact_lock(240240);

	SELECT * INTO last FROM spend_entries
	WHERE task = asked_task AND key = asked_key
	ORDER BY id DESC LIMIT 1;
	IF last.status = 'held' AND last.created_at <= lost_before THEN
		UPDATE spend_entries SET status = 'unknown' WHERE id = last.id;
	ELSIF last.status = 'held' OR last.answer IS NOT NULL THEN
		IF last.input_hash IS DISTINCT FROM asked_hash THEN
			RETURN QUERY SELECT 'other-input', NULL::uuid, NULL::jsonb;
		ELSIF last.status = 'held' THEN
			RETURN QUERY SELECT 'in-flight', NULL::uuid, NULL::jsonb;
		ELSE
			RETURN QUERY SELECT 'answered', NULL::uuid, last.answer;
		END IF;
		RETURN;
	END IF;

	SELECT coalesce(sum(micros), 0),
		coalesce(sum(micros) FILTER (WHERE task = asked_task), 0)
	INTO month_spent, task_spent
	FROM spend_entries WHERE created_at >= month_start;
	IF month_spent + worst > month_cap OR task_spent + worst > task_cap THEN
		RETURN QUERY SELECT 'capped', NULL::uuid, NULL::jsonb;
		RETURN;
	END IF;

	RETURN QUERY INSERT INTO spend_entries
		(service, task, key, status, micros, model, input_hash, created_at)
	VALUES ('openrouter', asked_task, asked_key, 'held', worst, asked_model, asked_hash, asked_at)
	RETURNING 'reserved', id, NULL::jsonb;
END
$$;--> statement-breakpoint
GRANT EXECUTE ON FUNCTION "spend_reserve" TO "app";
