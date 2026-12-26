// What the sheet "Add a lead" knows and does (DN-71). What was typed stays
// until it is added or thrown away: also without a connection, after an
// error, and on another tab. How it looks: add-sheet.tsx.
import {
  leaveSignedOut,
  listeners,
  type PageHost,
  staysFor,
  tooManyTries,
  unlessGoing,
} from "#/modules/foundation/client"
import { type Id, newId } from "#/lib/ids"
import { asKept, isReadable } from "#/lib/readable"
import type { Added } from "../../contract"
import { callApi } from "../list/state"
import { type Say, sayInToast } from "../list/says"

export const WHAT = "add-what"
export const NOTE = "add-note"
export const MOST_LETTERS = 5000

type Entry = { website?: string; name?: string; note?: string }

/** Sent, and there was no answer: it may be there. */
type Try = { entry: Entry; words: string }

/** Why the sheet is still open after an answer. */
export type Said =
  /** There was none. */
  | { kind: "failed" }
  /** There was none about a try before; these words weren't taken. */
  | { kind: "not-added" }
  /** A try before this one came through: these words find it. */
  | { kind: "unsure"; words: string }
  /** They asked to be deleted; it has as many notes as it can have. */
  | { kind: "blocked" | "full" }
  | { kind: "limited"; words: string }

export type AddState = {
  isOpen: boolean
  /** A website or a name. */
  what: string
  note: string
  problem: { what?: string; note?: string }
  said: Said | null
  /** At most one of them came through: they had the same id. */
  tries: readonly Try[]
  isSending: boolean
  /** "Discard this lead?" */
  isAsking: boolean
  offline: boolean
  focus: { field: string } | null
}

const EMPTY: AddState = {
  isOpen: false,
  what: "",
  note: "",
  problem: {},
  said: null,
  tries: [],
  isSending: false,
  isAsking: false,
  offline: false,
  focus: null,
}

export type Typed =
  | { kind: "nothing" | "broken" }
  | { kind: "name"; name: string }
  | { kind: "site"; website: string; host: string; shown: string }

/** What they typed: a site, a name, or a site that can't be one. Whether it
 *  really is one, our server knows. */
export function read(what: string): Typed {
  const text = what.trim()
  if (!isReadable(text)) return { kind: "nothing" }
  const hasScheme = /^https?:/i.test(text)
  // "J. Sample" and "Sample & Co." are names.
  const isSite = hasScheme || (/^\S+\.\S+$/.test(text) && !text.endsWith("."))
  if (!isSite) return { kind: "name", name: text }
  const url = hasScheme ? text : `https://${text}`
  if (!URL.canParse(url)) return { kind: "broken" }
  const { hostname, pathname, username } = new URL(url)
  // "info@larkhaven.example" is a mail address.
  if (!hostname.includes(".") || username) return { kind: "broken" }
  // As it was typed: a URL has "xn--bcher-kva" for "bücher".
  const [typed = ""] = text.replace(/^https?:[/\\]*/i, "").split(/[/\\?#:]/)
  const host = typed.toLowerCase().replace(/^www\./, "")
  const path = pathname === "/" ? "" : pathname
  return { kind: "site", website: text, host, shown: `${host}${path}` }
}

const NOT_A_SITE =
  "That isn’t a website. Try it like example.com, or type a name."
const MOST_NAME = 200

/** Nothing, if nobody could read it. */
function noteIn(typed: string) {
  const note = asKept(typed)
  return isReadable(note) ? note : ""
}

function problemIn({ what, note }: Pick<AddState, "what" | "note">) {
  const typed = read(what)
  const problem: AddState["problem"] = {}
  if (typed.kind === "nothing") problem.what = "Enter a website or a name."
  if (typed.kind === "broken") problem.what = NOT_A_SITE
  if (typed.kind === "name" && typed.name.length > MOST_NAME)
    problem.what = `A name has at most ${MOST_NAME} characters.`
  const over = noteIn(note).length - MOST_LETTERS
  if (over > 0)
    problem.note = `That’s ${over.toLocaleString("en")} character${over === 1 ? "" : "s"} too long.`
  return problem
}

/** What our server gets for what was typed. */
function entryOf({ what, note: typed }: Pick<AddState, "what" | "note">) {
  const is = read(what)
  const note = noteIn(typed)
  const entry: Entry = {
    ...(is.kind === "site" && { website: is.website }),
    ...(is.kind === "name" && { name: is.name }),
    ...(note && { note }),
  }
  return entry
}

const isSame = (one: Entry, other: Entry) =>
  JSON.stringify(one) === JSON.stringify(other)

/** Exactly this has been sent, and there was no answer. */
export function isTried(state: Pick<AddState, "what" | "note" | "tries">) {
  const now = entryOf(state)
  return state.tries.some(({ entry }) => isSame(entry, now))
}

/** Of a try that didn't end well, for who is on another tab by now. */
function newsOf(state: AddState): [title: string, text: string] {
  const name = state.what.trim()
  const isHere = "It’s still in the sheet."
  if (isTried(state))
    return [
      "No answer from Driftnet",
      `“${name}” may have been added. ${isHere}`,
    ]
  if (state.said?.kind === "blocked")
    return ["Not added", `“${name}” asked to be deleted. ${isHere}`]
  return ["Not added yet", `“${name}” is still in the sheet.`]
}

export type AddLead = ReturnType<typeof addLead>

type Typing = { target: { value: string } }

export function addLead({
  api = callApi,
  say = sayInToast,
  again,
  find,
  stays = staysFor,
}: {
  api?: typeof callApi
  say?: Pick<Say, "tell">
  /** The list has one more, or one in another place. */
  again: () => void
  /** Looks for these words in every view. */
  find: (words: string) => void
  stays?: typeof staysFor
}) {
  let state = EMPTY
  let host: PageHost | undefined
  /** The same for every try, so it is added once. Another one as soon as we
   *  know what became of it: a refusal says nothing about the try before.
   *  Made when it is needed: a Worker can't while it starts. */
  let entryId: Id<"Entry"> | undefined
  /** One of the tries came through with it: no other words ever will. */
  let isTaken = false
  let goTo: (leadId: Id<"Lead">, name: string) => void = () => {}
  const { subscribe, tell } = listeners()
  const set = (next: Partial<AddState>) => {
    state = { ...state, ...next }
    tell()
  }
  const hasWords = () => Boolean(state.what.trim() || state.note.trim())

  /** We know what became of it: the next one is an entry of its own. */
  function settled() {
    entryId = undefined
    isTaken = false
    set({ tries: [] })
  }

  function empty() {
    settled()
    set({ ...EMPTY, offline: state.offline })
  }

  function discard() {
    const mayBeThere = state.tries.length > 0
    empty()
    if (mayBeThere) again()
  }

  /** By a swipe, Escape, a tap outside, or Cancel. */
  function close() {
    // Its answer is on the way: then it says itself what became of it.
    if (state.isSending) return
    if (hasWords()) set({ isAsking: true })
    else empty()
  }

  const type = (field: "what" | "note", text: string) =>
    set({
      [field]: text,
      problem: { ...state.problem, [field]: undefined },
      // "It may be there already" is still so.
      ...(state.said?.kind !== "unsure" && { said: null }),
    })

  function answered(added: Added, name: string) {
    settled()
    if (added.result === "deleted-on-request")
      return stopped({ said: { kind: "blocked" } })
    const hasNote = noteIn(state.note) !== ""
    const { leadId } = added
    const open = () => goTo(leadId, name)
    empty()
    if (added.result === "added") say.tell("Added", name, open)
    if (added.result === "known")
      say.tell(
        "You have this one already",
        hasNote ? `Your note is with ${name}.` : name,
        open
      )
    if (added.result === "was-dismissed")
      say.tell("Back in New", `You dismissed ${name} once.`, open)
    again()
  }

  /** The sheet says why it is still open, and is closed on another tab. */
  function stopped(why: Partial<AddState>) {
    set({ ...why, isSending: false })
    if (state.isOpen) return
    say.tell(...newsOf(state))
  }

  async function add({ entry, words }: Try) {
    const id = (entryId ??= newId())
    const got = await api((ours) => ours.lead.add({ entryId: id, ...entry }))
    const others = state.tries.filter((one) => !isSame(one.entry, entry))
    // Without an answer it may be there. When it is refused, it isn't.
    if (got.kind === "failed" && !isTaken)
      set({ tries: [...others, { entry, words }] })
    if (got.kind === "wrong" || got.kind === "used-key") set({ tries: others })
    if (got.kind === "used-key") isTaken = true
    return got
  }

  /** This id has come through with other words. With which? Sent once more,
   *  only that try gets the answer it had. */
  async function addAfterOthers(now: Try) {
    const { tries } = state
    for (const before of tries) {
      const got = await add(before)
      if (got.kind === "used-key" || got.kind === "wrong") continue
      if (got.kind !== "done") return got
      if (got.value.result !== "deleted-on-request")
        return { kind: "unsure", words: before.words } as const
      // So that one isn't there.
      settled()
      return add(now)
    }
    // It is one of them all the same: the last one is the likeliest.
    const { words } = tries.at(-1) ?? now
    return { kind: "unsure", words } as const
  }

  async function send() {
    if (state.isSending || state.offline) return
    const problem = problemIn(state)
    const typed = read(state.what)
    const name = state.what.trim()
    if (problem.what || problem.note)
      return set({
        problem,
        said: null,
        focus: { field: problem.what ? WHAT : NOTE },
      })
    set({ problem: {}, said: null, isSending: true })
    const now: Try = {
      entry: entryOf(state),
      words: typed.kind === "site" ? typed.host : name,
    }
    const first = await add(now)
    const got = first.kind === "used-key" ? await addAfterOthers(now) : first
    switch (got.kind) {
      case "done":
        return answered(got.value, typed.kind === "site" ? typed.shown : name)
      case "signed-out":
        set({ isSending: false })
        // What was typed keeps the page here, which then says so.
        return void leaveSignedOut(host)
      case "wrong":
        if (got.fields?.includes("note"))
          return stopped({ said: { kind: "full" } })
        return stopped({
          problem: { what: NOT_A_SITE },
          focus: { field: WHAT },
        })
      case "unsure":
        return stopped({ said: got })
      case "limited": {
        const words = tooManyTries(Math.ceil(got.seconds / 60))
        return stopped({ said: { kind: "limited", words } })
      }
      default:
        return stopped({
          said: { kind: isTried(state) ? "failed" : "not-added" },
        })
    }
  }

  /** They looked, and it isn't there. */
  async function sendAsNew() {
    if (state.isSending || state.offline) return
    settled()
    await send()
  }

  /** The sheet keeps its words, for when they are back. */
  function look() {
    if (state.said?.kind !== "unsure" || state.offline) return
    set({ isOpen: false })
    find(state.said.words)
  }

  let isGuarded = false
  /** The words can wait in the sheet while another tab is open: from then on
   *  nothing leaves the app without asking. */
  function guard(on: PageHost) {
    if (isGuarded) return
    isGuarded = true
    stays(hasWords, { onEveryScreen: true })
    // Closing the browser's tab would lose them: it asks in its own words.
    const asks = unlessGoing(hasWords)
    on.addEventListener("beforeunload", (event) => {
      if (asks()) event.preventDefault()
    })
  }

  return {
    state: () => state,
    subscribe,
    open: () => {
      if (!state.offline) set({ isOpen: true })
    },
    close,
    keep: () => set({ isAsking: false }),
    discard,
    type,
    send,
    sendAsNew,
    look,
    /** What a tap or a key starts, and doesn't wait for. */
    on: {
      change: (isOpen: boolean) => {
        if (!isOpen) close()
      },
      what: ({ target }: Typing) => type("what", target.value),
      note: ({ target }: Typing) => type("note", target.value),
      submit: (event: { preventDefault: () => void }) => {
        event.preventDefault()
        void send()
      },
      sendAsNew: () => void sendAsNew(),
      look,
    },
    /** How a lead's page is opened, from the app's router. It stays after you
     *  left the list: so does the message with "Open". */
    opensWith(go: typeof goTo) {
      goTo = go
    },
    /** While the list is open. */
    watch(on: PageHost) {
      host = on
      const connection = () => set({ offline: !on.navigator.onLine })
      connection()
      guard(on)
      on.addEventListener("online", connection)
      on.addEventListener("offline", connection)
      return () => {
        on.removeEventListener("online", connection)
        on.removeEventListener("offline", connection)
        // The words stay, for when you come back.
        set({ isOpen: false, isAsking: false })
      }
    },
  }
}
