// What the owner signs in with, as the devices page shows it (DN-19).
import { symmetricDecrypt } from "better-auth/crypto"
import { eq } from "void/db"
import { z } from "zod"
import type { Account, OwnerSession } from "../contract.ts"
import { timedQuery } from "../db.ts"
import { twoFactors } from "../schema.ts"
import type { AuthQueries } from "./adapter.ts"
import { pendingChange } from "./change-email.ts"
import { emailOf } from "./notice.ts"

const Codes = z.array(z.string())

/** How many, never which. Better Auth keeps the unused ones, encrypted. */
async function codesLeft(
  db: AuthQueries,
  ownerId: string,
  secret: string
): Promise<number> {
  const [row] = await timedQuery("foundation.auth.find-codes", () =>
    db
      .select({ data: twoFactors.backupCodes })
      .from(twoFactors)
      .where(eq(twoFactors.userId, ownerId))
  )
  if (!row) return 0
  const codes = await symmetricDecrypt({ key: secret, data: row.data })
  return Codes.parse(JSON.parse(codes)).length
}

export async function readAccount(
  db: AuthQueries,
  { ownerId }: OwnerSession,
  secret = ""
): Promise<Account> {
  const [email, backupCodesLeft, emailChange] = await Promise.all([
    emailOf(db, ownerId),
    codesLeft(db, ownerId, secret),
    pendingChange(db),
  ])
  return { email, backupCodesLeft, emailChange }
}
