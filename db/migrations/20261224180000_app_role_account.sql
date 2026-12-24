-- By hand (DN-19): the owner may change their password and email in the app.
-- Only these columns: whose they are, whether the second step is on, and who
-- may sign in at all stay the setup command's, as the owner role.
GRANT UPDATE ("password", "updated_at") ON "accounts" TO "app";
--> statement-breakpoint
GRANT UPDATE ("email", "updated_at") ON "users" TO "app";
--> statement-breakpoint
-- Wrong codes are counted, backup codes used up and made anew. The
-- authenticator's own secret is not the app's to change.
REVOKE UPDATE ON "two_factors" FROM "app";
--> statement-breakpoint
GRANT UPDATE ("backup_codes", "failed_verification_count", "locked_until") ON "two_factors" TO "app";
