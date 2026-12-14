// DN-11 prototype: the Today screen's content and behaviour, shared by every
// variant so they differ only in design. Every name, company and number is
// made up: this repository is public.
import { useEffect, useState } from "react"

/** Which drawn website stands in for a lead's screenshot (art.tsx). */
export type SiteId = "roofing" | "thread" | "clinic" | "gym"
/** Which drawn portrait stands in for a person (art.tsx). */
export type PersonId = "dana" | "priya" | "mark" | "owen" | "mina" | "desk"

export type Draft = {
  id: string
  company: string
  contact: string
  person: PersonId
  site: SiteId
  channel: "Email" | "HN reply"
  /** Audit score out of 100, when the lead came from an audit. */
  score?: number
  /** What the picture shows, in a few words. */
  proof: string
  subject: string
  preview: string
}

export type Reply = {
  id: string
  name: string
  person: PersonId
  company: string
  /** How long ago, never a clock time. */
  age: string
  snippet: string
  body: string
}

export type Lead = {
  name: string
  place: string
  kind: string
  site: SiteId
  score: number
  issues: { label: string; severity: "high" | "medium" }[]
  categories: { label: string; score: number }[]
}

export const DRAFTS: Draft[] = [
  {
    id: "d1",
    company: "Northfield Roofing",
    contact: "Dana Whitlock",
    person: "dana",
    site: "roofing",
    channel: "Email",
    score: 41,
    proof: "Cookie banner covers the quote button",
    subject: "Your quote form doesn't send on phones",
    preview:
      "Hi Dana, I tried your free-quote form on an Android phone. The Submit button sits under the cookie banner, so nothing goes through.",
  },
  {
    id: "d2",
    company: "Kestrel Labs",
    contact: "Priya Raman",
    person: "priya",
    site: "thread",
    channel: "HN reply",
    proof: "Their post: React Native, 6 weeks",
    subject: "Re: React Native contractor, 6 weeks",
    preview:
      "Hi Priya, I've shipped two offline-first React apps on Cloudflare Workers and can start Monday. Here is the closest one.",
  },
  {
    id: "d3",
    company: "Cedar Hollow Chiropractic",
    contact: "Dr. Mark Ellery",
    person: "mark",
    site: "clinic",
    channel: "Email",
    score: 52,
    proof: "Booking page: 6.2 s to open",
    subject: "Your booking page takes 6.2 s to open",
    preview:
      "Hi Dr. Ellery, most of your visitors are on phones, and your booking page takes over six seconds to show anything.",
  },
]

export const REPLIES: Reply[] = [
  {
    id: "r1",
    name: "Owen Tate",
    person: "owen",
    company: "Lakeview Plumbing",
    age: "2 h",
    snippet: "Can you do it before March? We get busy in spring.",
    body: "Thanks for the audit, that form issue explains a lot. Can you do it before March? We get busy in spring. What would the fix cost?",
  },
  {
    id: "r2",
    name: "Mina Sol",
    person: "mina",
    company: "Parcelwise",
    age: "1 d",
    snippet: "Sending the contract tomorrow. Does net 15 work?",
    body: "Loved the onboarding teardown. Sending the contract tomorrow. Does net 15 work for you? Scope is the three screens we talked about.",
  },
]

export const LEAD: Lead = {
  name: "Ironvale Fitness",
  place: "Hamilton, ON",
  kind: "Gym",
  site: "gym",
  score: 38,
  issues: [
    { label: "No HTTPS redirect", severity: "high" },
    { label: "Main image shows after 5.8 s on phones", severity: "high" },
    { label: "Contact form fields have no labels", severity: "medium" },
  ],
  categories: [
    { label: "Speed, lab", score: 31 },
    { label: "Speed, real visitors", score: 44 },
    { label: "Accessibility", score: 52 },
    { label: "Basics", score: 20 },
    { label: "UI and UX", score: 47 },
  ],
}

/** The draft the engine writes when the owner asks for one from the audit. */
const LEAD_DRAFT: Draft = {
  id: "d4",
  company: "Ironvale Fitness",
  contact: "Front desk",
  person: "desk",
  site: "gym",
  channel: "Email",
  score: 38,
  proof: "Browser says the site is not secure",
  subject: "Your site opens as “Not secure”",
  preview:
    "Hi, visitors to ironvale see a browser warning before your sign-up page, because the site doesn't switch to HTTPS. It is a ten-minute fix.",
}

/** Money is stored in cents. */
export const EARNINGS = {
  totalCents: 186050,
  dueCents: 42000,
  paid: 2,
  due: 1,
  changePercent: 18,
  /** Paid per week of this month, oldest first. */
  weeksCents: [32000, 61050, 48000, 45000],
}

export const TABS = [
  { id: "today", label: "Today" },
  { id: "leads", label: "Leads" },
  { id: "approve", label: "Approve" },
  { id: "inbox", label: "Inbox" },
  { id: "deals", label: "Deals" },
] as const

/** What used to be a "More" tab: reached from the corner button. */
export const ELSEWHERE = [
  { id: "proof", label: "Proof pages" },
  { id: "ideas", label: "Product ideas" },
  { id: "audit", label: "Public audit" },
  { id: "settings", label: "Settings" },
] as const

export type TabId = (typeof TABS)[number]["id"]
export type ElsewhereId = (typeof ELSEWHERE)[number]["id"]
export type ScreenId = TabId | ElsewhereId

/** What the other screens say until their modules exist. */
export const SCREEN_EMPTY: Record<
  Exclude<ScreenId, "today">,
  { line: string; body: string }
> = {
  leads: {
    line: "The net is out.",
    body: "Hacker News, job boards and the monthly business map. Each catch arrives scored against what you do best.",
  },
  approve: {
    line: "Nothing leaves without you.",
    body: "Every first message to a new person stops here for one tap.",
  },
  inbox: {
    line: "Quiet for now.",
    body: "Answers to your outreach land here, the warm ones first.",
  },
  deals: {
    line: "From first reply to paid.",
    body: "Proposals, invoices and payments line up here.",
  },
  proof: {
    line: "Show, don't tell.",
    body: "Before-and-after pages you can send to a lead.",
  },
  ideas: {
    line: "Patterns worth building.",
    body: "Problems that keep showing up across leads, collected as product ideas.",
  },
  audit: {
    line: "An audit anyone can run.",
    body: "The public page that turns a curious visitor into a lead.",
  },
  settings: {
    line: "Tune the engine.",
    body: "Sources, sending limits and the spend cap.",
  },
}

const USD = /* @__PURE__ */ new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

export function formatCents(cents: number): string {
  return USD.format(cents / 100)
}

/** Dollars and cents apart, so a design can set the cents smaller. */
export function splitCents(cents: number): { whole: string; cents: string } {
  const [whole = "", fraction = "00"] = formatCents(cents).split(".")
  return { whole, cents: `.${fraction}` }
}

export function firstName(name: string): string {
  const parts = name.split(" ")
  return (parts[0] === "Dr." ? parts[1] : parts[0]) ?? name
}

export type Demo = "live" | "empty" | "loading"

type Snapshot = {
  drafts: Draft[]
  replies: Reply[]
  lead: Lead | null
  cleared: number
}
export type Toast = { key: number; text: string; undo: Snapshot | null }

/** The one thing to do now: drafts first, then replies. */
export type Next =
  | { kind: "draft"; draft: Draft }
  | { kind: "reply"; reply: Reply }
  | null

/**
 * The Today screen's state. `live` shows the skeleton briefly, then the
 * content; `empty` starts with nothing to do; `loading` stays a skeleton.
 */
export function useToday(demo: Demo) {
  const [loading, setLoading] = useState(demo !== "empty")
  const [drafts, setDrafts] = useState(demo === "empty" ? [] : DRAFTS)
  const [replies, setReplies] = useState(demo === "empty" ? [] : REPLIES)
  const [lead, setLead] = useState<Lead | null>(demo === "empty" ? null : LEAD)
  const [toast, setToast] = useState<Toast | null>(null)
  const [screen, setScreen] = useState<ScreenId>("today")
  const [cleared, setCleared] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (demo !== "live") return
    const timer = setTimeout(() => setLoading(false), 1100)
    return () => clearTimeout(timer)
  }, [demo])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 5000)
    return () => clearTimeout(timer)
  }, [toast])

  const say = (text: string, undoable = true) =>
    setToast((previous) => ({
      key: (previous ? previous.key : 0) + 1,
      text,
      undo: undoable ? { drafts, replies, lead, cleared } : null,
    }))

  const firstDraft = drafts[0]
  const firstReply = replies[0]
  const next: Next = firstDraft
    ? { kind: "draft", draft: firstDraft }
    : firstReply
      ? { kind: "reply", reply: firstReply }
      : null

  return {
    loading,
    drafts,
    replies,
    lead,
    toast,
    screen,
    next,
    /** How many things were cleared since the screen opened. */
    cleared,
    left: drafts.length + replies.length,
    paused,
    setPaused,
    /** A screen starts at its top, like a new page. */
    setScreen: (to: ScreenId) => {
      setScreen(to)
      window.scrollTo({ top: 0 })
    },
    done: drafts.length === 0 && replies.length === 0,
    approve: (id: string) => {
      const draft = drafts.find((item) => item.id === id)
      if (!draft) return
      const who = firstName(draft.contact)
      say(paused ? `Held for ${who}` : `Sent to ${who}`)
      setDrafts((list) => list.filter((item) => item.id !== id))
      setCleared((count) => count + 1)
    },
    /** Later: to the back of the queue. */
    skip: (id: string) => {
      const draft = drafts.find((item) => item.id === id)
      if (!draft) return
      setDrafts((list) => [...list.filter((item) => item.id !== id), draft])
    },
    handle: (id: string) => {
      say("Reply handled")
      setReplies((list) => list.filter((item) => item.id !== id))
      setCleared((count) => count + 1)
    },
    dismissLead: () => {
      say("Lead skipped")
      setLead(null)
    },
    /** From the audit: the engine writes a draft for this lead. */
    draftLead: () => {
      if (!lead) return
      say(`Draft ready for ${lead.name}`)
      setDrafts((list) => [...list, LEAD_DRAFT])
      setLead(null)
    },
    addLead: (host: string) => {
      say(`Auditing ${host}`, false)
    },
    undo: () => {
      if (!toast?.undo) return
      setDrafts(toast.undo.drafts)
      setReplies(toast.undo.replies)
      setLead(toast.undo.lead)
      setCleared(toast.undo.cleared)
      setToast(null)
    },
  }
}

export type Today = ReturnType<typeof useToday>

/**
 * Items that animate out before they leave the state: `leave(id, then)`
 * marks the id, waits `ms`, then runs `then`. No wait with reduced motion.
 */
export function useLeaving(ms: number) {
  const [leaving, setLeaving] = useState<string[]>([])
  return {
    isLeaving: (id: string) => leaving.includes(id),
    leave: (id: string, then: () => void) => {
      const reduce = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches
      if (reduce) {
        then()
        return
      }
      if (leaving.includes(id)) return
      setLeaving((ids) => [...ids, id])
      setTimeout(() => {
        then()
        setLeaving((ids) => ids.filter((other) => other !== id))
      }, ms)
    },
  }
}
