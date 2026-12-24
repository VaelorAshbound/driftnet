import { sql } from "drizzle-orm"
import { expect, test } from "vite-plus/test"
import { useOwner } from "#test/support/sign-in.ts"

// DN-19: the owner changes their password and email in the app. What makes
// the account theirs stays out of the app's reach.
const owner = useOwner()

test.each([
  sql`update users set email = 'new@example.com', updated_at = now()`,
  sql`update accounts set password = 'a hash', updated_at = now()`,
  sql`update two_factors set backup_codes = '', failed_verification_count = 1, locked_until = now()`,
])("the app's role may change these %#", async (statement) => {
  await expect(owner.db.execute(statement)).resolves.toBeTruthy()
})

test.each([
  sql`update users set two_factor_enabled = false`,
  sql`update users set id = gen_random_uuid()`,
  sql`update users set email_verified = false`,
  sql`update accounts set provider_id = 'other'`,
  sql`update accounts set user_id = gen_random_uuid()`,
  sql`update two_factors set secret = 'mine'`,
  sql`update two_factors set verified = false`,
  sql`delete from users`,
  sql`delete from accounts`,
  sql`delete from two_factors`,
  sql`insert into accounts (id) values (gen_random_uuid())`,
])("and none of these %#", async (statement) => {
  await expect(owner.db.execute(statement)).rejects.toMatchObject({
    cause: { code: "42501" },
  })
})
