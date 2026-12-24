// Where the owner is signed in, and signing a device out (DN-19).
import { and, desc, eq, gt, like, ne, type SQL } from "void/db"
import type { Id } from "#/lib/ids.ts"
import type { OwnerSession, SignedInDevice } from "../contract.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { sessions, verifications } from "../schema.ts"
import { FRESH_SECONDS } from "./auth.ts"
import type { AuthDatabase, AuthQueries } from "./adapter.ts"
import { deviceName } from "./device-name.ts"

type SessionId = Id<"Session">

export async function listDevices(
  db: AuthDatabase,
  owner: OwnerSession
): Promise<SignedInDevice[]> {
  const rows = await timedQuery("foundation.session.list", () =>
    db
      .select({
        id: sessions.id,
        userAgent: sessions.userAgent,
        lastSeenAt: sessions.updatedAt,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.userId, owner.ownerId),
          gt(sessions.expiresAt, new Date())
        )
      )
      .orderBy(desc(sessions.updatedAt))
  )
  const devices = rows.map(({ id, userAgent, lastSeenAt }) => ({
    sessionId: id as SessionId,
    device: deviceName(userAgent),
    lastSeenAt,
    isCurrent: id === owner.sessionId,
  }))
  return devices.toSorted((a, b) => Number(b.isCurrent) - Number(a.isCurrent))
}

/** Signs out, and ends "Trust this device" everywhere: which browser a trust
 *  belongs to isn't kept, and the password alone mustn't be enough on a lost
 *  one. The others only type a code once more. In a transaction. */
async function signOut(
  tx: AuthQueries,
  which: "one" | "others" | "all",
  where?: SQL
): Promise<number> {
  const gone = await timedQuery("foundation.session.delete", () =>
    tx.delete(sessions).where(where).returning({ id: sessions.id })
  )
  if (gone.length === 0 && which === "one") return 0
  await timedQuery("foundation.session.end-trust", () =>
    tx
      .delete(verifications)
      .where(like(verifications.identifier, "trust-device-%"))
  )
  log.info("foundation.session.revoked", { which, count: gone.length })
  return gone.length
}

export const signOutDevice = (
  db: AuthDatabase,
  owner: OwnerSession,
  id: SessionId
) =>
  db.transaction((tx) =>
    signOut(
      tx,
      "one",
      and(eq(sessions.userId, owner.ownerId), eq(sessions.id, id))
    )
  )

export const signOutOthers = (tx: AuthQueries, owner: OwnerSession) =>
  signOut(tx, "others", ne(sessions.id, owner.sessionId))

/** Driftnet has one owner: every session is theirs. */
export const signOutEverywhere = (tx: AuthQueries) => signOut(tx, "all")

/** Whether the owner signed in here just now, as what can't be undone asks. */
export async function isFresh(
  db: AuthDatabase,
  owner: OwnerSession
): Promise<boolean> {
  const since = new Date(Date.now() - FRESH_SECONDS * 1000)
  const rows = await timedQuery("foundation.session.find-fresh", () =>
    db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(eq(sessions.id, owner.sessionId), gt(sessions.createdAt, since))
      )
  )
  return rows.length > 0
}
