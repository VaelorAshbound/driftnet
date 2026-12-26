// One decision at our server (DN-70): sent, and when the answer is lost or
// another device was first, how the lead is now. What the list shows
// meanwhile: decide.ts.
import type { Got, Refused } from "#/modules/foundation/client"
import type { LeadRow, LeadStatus } from "../../contract"
import type { callApi } from "./state"

/** How the lead is at our server, as far as we know. */
type Known = { version: number; status: LeadStatus }

export type Outcome = Known &
  (
    | { kind: "done"; isElsewhere: boolean }
    /** Nothing changed; nobody knows; it is deleted. */
    | { kind: "failed" | "silent" | "gone" | "signed-out" }
    /** By another device, to something else. */
    | { kind: "changed"; name: string }
  )

export type Wanted = {
  lead: Pick<LeadRow, "leadId" | "name">
  to: LeadStatus
  known: Known
  /** Done by another device too: that is what you wanted. */
  isUndo: boolean
}

/** Gives back what sends a move after the one before it. */
export function askServer(api: typeof callApi) {
  /** What was wanted of a lead at this version, without an answer: one of
   *  them may have come through. */
  const unanswered = new Map<string, { version: number; to: LeadStatus[] }>()

  async function ask(move: Wanted, known: Known): Promise<Outcome> {
    const { leadId } = move.lead
    const { to: status } = move
    const before = unanswered.get(leadId)
    const tried = before?.version === known.version ? before.to : []
    const got: Got<{ version: number }> | Refused = await api((ours) =>
      ours.lead.setStatus({ leadId, status, expectedVersion: known.version })
    )
    if (got.kind === "done")
      return { kind: "done", ...got.value, status, isElsewhere: false }
    if (got.kind === "missing") return { ...known, kind: "gone" }
    if (got.kind === "signed-out") return { ...known, kind: "signed-out" }
    if (got.kind !== "failed" && got.kind !== "conflict")
      return { ...known, kind: "failed" }
    // The answer got lost, or another device was first: how is it now?
    const read = await api((ours) => ours.lead.get({ leadId }))
    if (read.kind === "missing") return { ...known, kind: "gone" }
    if (read.kind === "signed-out") return { ...known, kind: "signed-out" }
    if (read.kind !== "done") {
      const { version } = known
      unanswered.set(leadId, { version, to: [...tried, status] })
      return { ...known, kind: "silent" }
    }
    unanswered.delete(leadId)
    const { version, name, status: is } = read.value
    const now = { version, status: is }
    const isConflict = got.kind === "conflict"
    if (is === status)
      return {
        ...now,
        kind: "done",
        isElsewhere: isConflict && !move.isUndo && !tried.includes(status),
      }
    if (version === known.version) return { ...known, kind: "failed" }
    // One before did come through: this one goes on from there.
    if (tried.includes(is) && version === known.version + 1)
      return isConflict ? ask(move, now) : { ...now, kind: "failed" }
    return { ...now, kind: "changed", name }
  }

  /** After the one before it. What another device did meanwhile, you haven't
   *  seen: then this one isn't sent. */
  async function follow(
    move: Wanted,
    before: Promise<Outcome> | undefined
  ): Promise<Outcome> {
    if (!before) return ask(move, move.known)
    const was = await before
    const { version, status } = was
    if (was.kind === "done" && was.isElsewhere)
      return { kind: "changed", version, status, name: move.lead.name }
    if (["gone", "signed-out", "changed"].includes(was.kind)) return was
    if (was.kind === "failed" && status === move.to)
      return { kind: "done", version, status, isElsewhere: false }
    return ask(move, was)
  }

  return follow
}
