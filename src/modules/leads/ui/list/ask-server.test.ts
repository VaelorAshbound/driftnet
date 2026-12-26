import { expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import type { LeadStatus } from "../../contract.ts"
import { askServer, type Outcome, type Wanted } from "./ask-server.ts"
import type { callApi } from "./state.ts"

// DN-70: one decision at our server, by what it answers. With a real one, and
// what the list shows: decide.test.ts.
type Answer = Awaited<ReturnType<typeof callApi>>

const lead = { leadId: newId<"Lead">(), name: "Larkhaven" }
const wanted = (to: LeadStatus, more: Partial<Wanted> = {}): Wanted => ({
  lead,
  to,
  known: { version: 1, status: "new" },
  isUndo: false,
  ...more,
})
const failed: Answer = { kind: "failed" }
const conflict: Answer = { kind: "conflict" }
const done = (version: number): Answer => ({ kind: "done", value: { version } })
/** How the lead is, when it is read again. */
const is = (status: LeadStatus, version: number): Answer => ({
  kind: "done",
  value: { status, version, name: "Larkhaven Ltd" },
})

/** Our server gives these, one after the other. `sent`: what it was told. */
function server(...answers: Answer[]) {
  const sent: string[] = []
  const ours = {
    lead: {
      setStatus: (move: { status: string; expectedVersion: number }) =>
        void sent.push(`${move.status} from ${move.expectedVersion}`),
      get: () => undefined,
    },
  }
  const api = async (ask: (to: typeof ours) => unknown) => {
    ask(ours)
    const answer = answers.shift()
    if (!answer) throw new Error("asked too often")
    return answer
  }
  const follow = askServer(api as unknown as typeof callApi)
  return { follow, sent, left: answers }
}

test.each<[string, Answer[], Partial<Outcome> & { isElsewhere?: boolean }]>([
  ["done", [done(2)], { kind: "done", version: 2, isElsewhere: false }],
  ["deleted", [{ kind: "missing" }], { kind: "gone", version: 1 }],
  ["signed out", [{ kind: "signed-out" }], { kind: "signed-out" }],
  ["too many", [{ kind: "limited", seconds: 9 }], { kind: "failed" }],
  ["lost, but saved", [failed, is("saved", 2)], { kind: "done", version: 2 }],
  ["lost, not saved", [failed, is("new", 1)], { kind: "failed", version: 1 }],
  ["lost, then deleted", [failed, { kind: "missing" }], { kind: "gone" }],
  [
    "lost, then signed out",
    [failed, { kind: "signed-out" }],
    { kind: "signed-out" },
  ],
  ["lost twice", [failed, failed], { kind: "silent", status: "new" }],
  [
    "saved by another device",
    [conflict, is("saved", 2)],
    { kind: "done", isElsewhere: true },
  ],
  [
    "dismissed by another device",
    [conflict, is("dismissed", 2)],
    { kind: "changed", status: "dismissed", name: "Larkhaven Ltd" },
  ],
])("%s", async (_, answers, outcome) => {
  const { follow, left } = server(...answers)
  expect(await follow(wanted("saved"), undefined)).toMatchObject(outcome)
  expect(left).toEqual([])
})

test("an Undo that another device did too is what you wanted", async () => {
  const { follow } = server(conflict, is("new", 3))
  const undo = wanted("new", {
    known: { version: 2, status: "saved" },
    isUndo: true,
  })
  expect(await follow(undo, undefined)).toMatchObject({
    kind: "done",
    isElsewhere: false,
  })
})

test("one without an answer did come through: the next goes on from it", async () => {
  const { follow, left, sent } = server(
    failed,
    failed,
    conflict,
    is("saved", 2),
    done(3)
  )
  expect(await follow(wanted("saved"), undefined)).toMatchObject({
    kind: "silent",
  })
  expect(await follow(wanted("dismissed"), undefined)).toEqual({
    kind: "done",
    status: "dismissed",
    version: 3,
    isElsewhere: false,
  })
  expect(sent).toEqual(["saved from 1", "dismissed from 1", "dismissed from 2"])
  expect(left).toEqual([])
})

test("an old one without an answer isn't taken for what another device did", async () => {
  const { follow } = server(failed, failed, done(2), conflict, is("saved", 3))
  await follow(wanted("saved"), undefined)
  const dismissed = await follow(wanted("dismissed"), undefined)
  expect(dismissed.kind).toBe("done")
  const back = wanted("new", { known: dismissed })
  expect(await follow(back, undefined)).toMatchObject({
    kind: "changed",
    status: "saved",
    version: 3,
  })
})

test("and when that next one gets lost too, it isn't sent again", async () => {
  const { follow, left } = server(failed, failed, failed, is("saved", 2))
  await follow(wanted("saved"), undefined)
  expect(await follow(wanted("dismissed"), undefined)).toEqual({
    kind: "failed",
    status: "saved",
    version: 2,
  })
  expect(left).toEqual([])
})

const known = { version: 2, status: "saved" } as const
test.each<[string, Outcome, Answer[], Partial<Outcome>, string[]]>([
  [
    "done: it starts from that version",
    { ...known, kind: "done", isElsewhere: false },
    [done(3)],
    { kind: "done", version: 3 },
    ["new from 2"],
  ],
  [
    "done by another device: you haven't seen that",
    { ...known, kind: "done", isElsewhere: true },
    [],
    { kind: "changed", version: 2, status: "saved" },
    [],
  ],
  [
    "deleted: so is this one",
    { ...known, kind: "gone" },
    [],
    { kind: "gone" },
    [],
  ],
  [
    "failed: it is as you want it already",
    { version: 1, status: "new", kind: "failed" },
    [],
    { kind: "done", version: 1, status: "new" },
    [],
  ],
  [
    "failed, and it isn't what you want: this one is sent",
    { ...known, kind: "failed" },
    [done(3)],
    { kind: "done", version: 3, status: "new" },
    ["new from 2"],
  ],
])("the one before it is %s", async (_, before, answers, outcome, calls) => {
  const { follow, left, sent } = server(...answers)
  const undo = wanted("new", { isUndo: true })
  expect(await follow(undo, Promise.resolve(before))).toMatchObject(outcome)
  expect(sent).toEqual(calls)
  expect(left).toEqual([])
})
