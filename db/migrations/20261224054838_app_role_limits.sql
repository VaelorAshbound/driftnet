-- By hand (DN-30): what the app's role may cost and do. Postgres gives a
-- connection these limits when it opens, so Hyperdrive's pool keeps them.

-- A query that never ends holds its connection and its locks. Work that
-- needs longer asks for it: `set local statement_timeout` in its transaction.
ALTER ROLE "app" SET statement_timeout = '10s';
--> statement-breakpoint
-- Hyperdrive opens up to 60, and a second pool when it can't reach its
-- first. The rest of Neon's 450 stay free for migrations and repairs.
ALTER ROLE "app" CONNECTION LIMIT 120;
--> statement-breakpoint
-- Postgres lets everyone run a new function. From here on, one of ours needs
-- `GRANT EXECUTE ON FUNCTION … TO "app"` in the migration that makes it.
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
