// DN-11 prototype: the Today screen's content and behaviour, shared by every
// variant so they differ only in design. Every name, company and number is
// made up: this repository is public.
import { useEffect, useState } from "react"

export type Draft = {
  id: string
  company: string
  contact: string
  channel: "Email" | "HN reply" | "Bluesky DM"
  source: string
  /** Audit score out of 100, when the lead came from an audit. */
  score?: number
  subject: string
  preview: string
}

export type Reply = {
  id: string
  name: string
  initials: string
  company: string
  received: string
  snippet: string
  body: string
}

export type Lead = {
  name: string
  place: string
  kind: string
  score: number
  issues: { label: string; severity: "high" | "medium" }[]
  categories: { label: string; score: number }[]
}

export const DRAFTS: Draft[] = [
  {
    id: "d1",
    company: "Northfield Roofing",
    contact: "Dana Whitlock",
    channel: "Email",
    source: "Audit",
    score: 41,
    subject: "Your quote form doesn't send on phones",
    preview:
      "Hi Dana, I tried your free-quote form on an Android phone and the Submit button sits under the cookie banner, so nothing goes through.",
  },
  {
    id: "d2",
    company: "Kestrel Labs",
    contact: "Priya Raman",
    channel: "HN reply",
    source: "HN Freelancer",
    subject: "Re: React Native contractor, 6 weeks",
    preview:
      "Hi Priya, I've shipped two offline-first React apps on Cloudflare Workers and can start Monday. Here is the closest one.",
  },
  {
    id: "d3",
    company: "Cedar Hollow Chiropractic",
    contact: "Dr. Mark Ellery",
    channel: "Email",
    source: "Audit",
    score: 52,
    subject: "Booking page takes 6.2 s to open",
    preview:
      "Hi Dr. Ellery, most of your visitors are on phones, and your booking page takes over six seconds to show anything.",
  },
]

export const REPLIES: Reply[] = [
  {
    id: "r1",
    name: "Owen Tate",
    initials: "OT",
    company: "Lakeview Plumbing",
    received: "9:41",
    snippet: "Can you do it before March? We get busy in spring.",
    body: "Thanks for the audit, that form issue explains a lot. Can you do it before March? We get busy in spring. What would the fix cost?",
  },
  {
    id: "r2",
    name: "Mina Sol",
    initials: "MS",
    company: "Parcelwise (Show HN)",
    received: "Yesterday",
    snippet: "Sending the contract tomorrow, does net 15 work?",
    body: "Loved the onboarding teardown. Sending the contract tomorrow, does net 15 work for you? Scope is the three screens we talked about.",
  },
]

export const LEAD: Lead = {
  name: "Ironvale Fitness",
  place: "Hamilton, ON",
  kind: "Gym",
  score: 38,
  issues: [
    { label: "No HTTPS redirect", severity: "high" },
    { label: "Main image shows after 5.8 s on mobile", severity: "high" },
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

export const EARNINGS = {
  month: "December",
  totalCents: 186050,
  dueCents: 42000,
  paid: 2,
  due: 1,
  changePercent: 18,
  /** Paid per week, oldest first. */
  weeksCents: [32000, 61050, 48000, 45000],
}

export const TODAY_LABEL = "Sunday, 14 December"
export const NEXT_RUN = "02:00"

export const TABS = [
  { id: "today", label: "Today" },
  { id: "leads", label: "Leads" },
  { id: "approve", label: "Approve" },
  { id: "inbox", label: "Inbox" },
  { id: "deals", label: "Deals" },
  { id: "more", label: "More" },
] as const

export type TabId = (typeof TABS)[number]["id"]

/** What the other tabs say until their modules exist. */
export const TAB_EMPTY: Record<
  Exclude<TabId, "today">,
  { title: string; body: string }
> = {
  leads: {
    title: "Leads land here",
    body: "Hacker News, job boards and the monthly business map, each lead scored against your strengths.",
  },
  approve: {
    title: "Nothing waits for approval",
    body: "Every first message to a new person stops here for one tap.",
  },
  inbox: {
    title: "Replies, grouped and sorted",
    body: "Answers to your outreach arrive here, the warm ones first.",
  },
  deals: {
    title: "Deals and earnings",
    body: "Proposals, invoices and payments, from first reply to paid.",
  },
  more: {
    title: "Everything else",
    body: "Proof pages, product ideas, the public audit and settings.",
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

export type Demo = "live" | "empty" | "loading"

type Snapshot = { drafts: Draft[]; replies: Reply[]; lead: Lead | null }
export type Toast = { key: number; text: string; undo: Snapshot }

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
  const [tab, setTab] = useState<TabId>("today")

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

  const snapshot = (): Snapshot => ({ drafts, replies, lead })
  const say = (text: string) =>
    setToast((previous) => ({
      key: (previous ? previous.key : 0) + 1,
      text,
      undo: snapshot(),
    }))

  return {
    loading,
    drafts,
    replies,
    lead,
    toast,
    tab,
    /** A tab starts at its top, like a new screen. */
    setTab: (next: TabId) => {
      setTab(next)
      window.scrollTo({ top: 0 })
    },
    done: drafts.length === 0 && replies.length === 0,
    approve: (id: string) => {
      const draft = drafts.find((item) => item.id === id)
      if (!draft) return
      say(`Sent to ${draft.contact.split(" ")[0]} at ${draft.company}`)
      setDrafts(drafts.filter((item) => item.id !== id))
    },
    /** Later: to the back of the queue. */
    skip: (id: string) => {
      const draft = drafts.find((item) => item.id === id)
      if (!draft) return
      setDrafts([...drafts.filter((item) => item.id !== id), draft])
    },
    handle: (id: string) => {
      say("Reply marked handled")
      setReplies(replies.filter((item) => item.id !== id))
    },
    dismissLead: () => {
      say("Lead skipped for this month")
      setLead(null)
    },
    undo: () => {
      if (!toast) return
      setDrafts(toast.undo.drafts)
      setReplies(toast.undo.replies)
      setLead(toast.undo.lead)
      setToast(null)
    },
    closeToast: () => {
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
      setLeaving((ids) => [...ids, id])
      setTimeout(() => {
        then()
        setLeaving((ids) => ids.filter((other) => other !== id))
      }, ms)
    },
  }
}
