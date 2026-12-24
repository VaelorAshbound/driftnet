// Writes the one account Driftnet has, the way Better Auth reads it. Only the
// database's owner role may (the migration), so the app can't do this.
import {
  generateRandomString,
  hashPassword,
  symmetricEncrypt,
} from "better-auth/crypto"
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core"
import {
  accounts,
  twoFactors,
  users,
} from "../../src/modules/foundation/schema.ts"

export type Database = PgDatabase<PgQueryResultHKT>

export type NewOwner = {
  email: string
  password: string
  /** Already in the owner's app: they typed a right code. */
  totpSecret: string
  /** The BETTER_AUTH_SECRET of the app that will read the account. */
  authSecret: string
}

export const newTotpSecret = () => generateRandomString(32)

const newBackupCode = () =>
  [0, 1].map(() => generateRandomString(5, "a-z", "0-9")).join("-")

export async function hasOwner(db: Database): Promise<boolean> {
  return (await db.$count(users)) > 0
}

/** All of it or nothing. Gives the backup codes, which nobody can read later. */
export async function createOwner(
  db: Database,
  { email, password, totpSecret, authSecret }: NewOwner
): Promise<string[]> {
  const backupCodes = Array.from({ length: 10 }, newBackupCode)
  const encrypt = (data: string) => symmetricEncrypt({ key: authSecret, data })
  const hash = await hashPassword(password)
  const authenticator = {
    secret: await encrypt(totpSecret),
    backupCodes: await encrypt(JSON.stringify(backupCodes)),
    verified: true,
  }
  await db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        name: "Owner",
        email,
        emailVerified: true,
        twoFactorEnabled: true,
      })
      .returning({ id: users.id })
    if (!user) throw new Error("the owner's row wasn't written")
    await tx.insert(accounts).values({
      userId: user.id,
      accountId: user.id,
      providerId: "credential",
      password: hash,
    })
    await tx.insert(twoFactors).values({ userId: user.id, ...authenticator })
  })
  return backupCodes
}
