// DN-11 prototype: the Today screen's content and behaviour, shared by every
// variant so they differ only in design. Every name, company and number is
// made up: this repository is public.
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

export type TabId = (typeof TABS)[number]["id"]
const USD = /* @__PURE__ */ new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
})

export function formatCents(cents: number): string {
  return USD.format(cents / 100)
}

export type Demo = "live" | "empty" | "loading"
