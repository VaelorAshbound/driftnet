// DN-12 run 3: the account pages' made-up data. The public identity is the
// real public one; everything private (legal name, company, address, prices,
// goals) is invented, as are the devices.

export type SectionId =
  | "identity"
  | "legal"
  | "company"
  | "offers"
  | "goals"
  | "schedule"

/** A form's fields are strings while you type; the server stores cents,
 *  numbers and booleans (C2). */
export type Fields = Record<string, string>
export type OfferRow = {
  id: string
  name: string
  from: string
  to: string
  fromDays: string
  toDays: string
}
export type Values = {
  identity: Fields
  legal: Fields
  company: Fields
  offers: OfferRow[]
  goals: Fields
  schedule: Fields
}
export type SectionValue = Values[SectionId]

export type FieldSpec = {
  key: string
  label: string
  autoComplete?: string
  type?: "text" | "url" | "time" | "money" | "multiline" | "switch" | "zone"
  hint?: string
}

export const SECTIONS: {
  id: SectionId
  title: string
  /** What it is for, said where it isn't set yet. */
  purpose: string
  fields: FieldSpec[]
}[] = [
  {
    id: "identity",
    title: "Identity",
    purpose:
      "Outreach can’t send until this is set: every email is signed with it.",
    fields: [
      {
        key: "publicName",
        label: "Public name",
        autoComplete: "name",
      },
      { key: "brand", label: "Brand", autoComplete: "organization" },
      {
        key: "portfolioUrl",
        label: "Portfolio",
        autoComplete: "url",
        type: "url",
      },
      { key: "teamUrl", label: "Team page", autoComplete: "url", type: "url" },
      {
        key: "signature",
        label: "Signature",
        type: "multiline",
        hint: "Up to 3 lines and 120 characters. Goes under every email.",
      },
    ],
  },
  {
    id: "legal",
    title: "Legal name",
    purpose:
      "Proposals, contracts and invoices need it before they can be made.",
    fields: [
      {
        key: "legalName",
        label: "Legal name",
        autoComplete: "name",
        hint: "Only in proposals, contracts and invoices. Never on public pages, in logs or in emails.",
      },
    ],
  },
  {
    id: "company",
    title: "Company footer",
    purpose:
      "Every email and proof page ends with it. The law in most places asks for a postal address.",
    fields: [
      {
        key: "registeredName",
        label: "Registered name",
        autoComplete: "organization",
      },
      {
        key: "street",
        label: "Street",
        autoComplete: "address-line1",
      },
      { key: "town", label: "Town", autoComplete: "address-level2" },
      { key: "postcode", label: "Postcode", autoComplete: "postal-code" },
      { key: "teamLine", label: "Team line" },
      {
        key: "isPastClient",
        label: "Mention the company as a past client",
        type: "switch",
        hint: "Off: the footer names the company only as the one you work within.",
      },
    ],
  },
  {
    id: "offers",
    title: "Offers",
    purpose:
      "Drafts quote from these. Without them, a draft can’t name a price.",
    fields: [],
  },
  {
    id: "goals",
    title: "Goals",
    purpose: "Deals measures the month against these.",
    fields: [
      { key: "first", label: "First goal, per month", type: "money" },
      { key: "second", label: "Second goal, per month", type: "money" },
      { key: "third", label: "Third goal, per month", type: "money" },
    ],
  },
  {
    id: "schedule",
    title: "Schedule",
    purpose: "Quiet hours and the send window come from here.",
    fields: [
      { key: "timeZone", label: "Time zone", type: "zone" },
      { key: "quietStart", label: "Quiet from", type: "time" },
      { key: "quietEnd", label: "Quiet until", type: "time" },
      { key: "sendStart", label: "Send from", type: "time" },
      { key: "sendEnd", label: "Send until", type: "time" },
    ],
  },
]

export function sectionOf(id: SectionId) {
  const found = SECTIONS.find((section) => section.id === id)
  if (!found) throw new Error(`No section ${id}`)
  return found
}

export const VALUES: Values = {
  identity: {
    publicName: "Vaelor Ashbound",
    brand: "RuntimeDrift",
    portfolioUrl: "https://runtimedrift.dev",
    teamUrl: "https://runtimedrift.dev/team",
    signature: "Vaelor Ashbound\nRuntimeDrift · runtimedrift.dev",
  },
  legal: { legalName: "Jordan Sample" },
  company: {
    registeredName: "Example Studio Ltd",
    street: "12 Harbour Row",
    town: "Larkhaven",
    postcode: "LK1 2AB",
    teamLine: "RuntimeDrift is a team within Example Studio Ltd.",
    isPastClient: "",
  },
  offers: [
    offer("o1", "Speed fix", "600", "1,200", "2", "4"),
    offer("o2", "Fix-it sprint", "2,000", "4,000", "5", "10"),
    offer("o3", "AI assistant", "3,000", "6,000", "10", "15"),
    offer("o4", "Small rebuild", "5,000", "12,000", "15", "30"),
    offer("o5", "Care plan", "300", "600", "1", "1"),
  ],
  goals: { first: "3,000", second: "6,000", third: "10,000" },
  schedule: {
    timeZone: "UTC",
    quietStart: "22:00",
    quietEnd: "07:00",
    sendStart: "09:00",
    sendEnd: "17:00",
  },
}

function offer(
  id: string,
  name: string,
  from: string,
  to: string,
  fromDays: string,
  toDays: string
): OfferRow {
  return { id, name, from, to, fromDays, toDays }
}

/** First run: three sections still empty. */
export const FIRST_RUN: Values = {
  ...VALUES,
  identity: blank(VALUES.identity),
  company: blank(VALUES.company),
  offers: [],
}

function blank(fields: Fields): Fields {
  return Object.fromEntries(Object.keys(fields).map((key) => [key, ""]))
}

/** What another device saved meanwhile (the conflict state). */
export const THEIRS: Fields = {
  ...VALUES.identity,
  brand: "RuntimeDrift Studio",
  signature: "Vaelor Ashbound\nRuntimeDrift Studio · runtimedrift.dev",
}

export function isSet(id: SectionId, values: Values): boolean {
  const value = values[id]
  if (Array.isArray(value)) return value.length > 0
  return Object.entries(value).some(
    ([key, text]) => key !== "isPastClient" && text.trim() !== ""
  )
}

export const ZONES = [
  "UTC",
  "Africa/Lagos",
  "America/Los_Angeles",
  "America/New_York",
  "America/Sao_Paulo",
  "Asia/Kolkata",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
  "Europe/Berlin",
  "Europe/London",
  "Pacific/Auckland",
]

// Sign-in and devices.

export type Session = {
  id: string
  device: string
  browser: string
  seen: string
  current?: boolean
  /** Already ended on the server (expired): signing it out is a no-op. */
  gone?: boolean
}
export const SESSIONS: Session[] = [
  {
    id: "s1",
    device: "Android phone",
    browser: "Chrome",
    seen: "Active now",
    current: true,
  },
  {
    id: "s2",
    device: "Linux laptop",
    browser: "Firefox",
    seen: "Active 2 hours ago",
  },
  {
    id: "s3",
    device: "Windows desktop",
    browser: "Edge",
    seen: "Active 9 days ago",
    gone: true,
  },
]

export type Passkey = { id: string; name: string; added: string; used: string }
export const PASSKEYS: Passkey[] = [
  {
    id: "p1",
    name: "Phone fingerprint",
    added: "Added 12 Dec 2026",
    used: "Used today",
  },
  {
    id: "p2",
    name: "Laptop fingerprint",
    added: "Added 13 Dec 2026",
    used: "Used yesterday",
  },
]

export const CODES_TOTAL = 10
/** Made up, in the shape of Better Auth's backup codes. */
export const NEW_CODES = [
  "k7rq-2mxd",
  "p4wz-9tbc",
  "h2nv-6jfe",
  "x8ls-3qke",
  "c5ym-7rwa",
  "t9gd-4npu",
  "b3fh-8vzs",
  "m6ke-2xqt",
  "w4jp-5cny",
  "r7ua-9hdl",
]
export const EMAIL = "owner@example.com"

// Notifications.

export type Kind = {
  id: string
  label: string
  example: string
  /** job-failed and payment-received come through quiet hours (C5). */
  throughQuiet?: boolean
}
export const KINDS: Kind[] = [
  {
    id: "drafts-ready",
    label: "Drafts ready",
    example: "8 drafts ready to approve",
  },
  { id: "reply-received", label: "Reply received", example: "3 new replies" },
  {
    id: "payment-received",
    label: "Payment received",
    example: "A payment of $1,200 arrived",
    throughQuiet: true,
  },
  {
    id: "job-failed",
    label: "Job failed",
    example: "The morning search stopped. Tap to see why.",
    throughQuiet: true,
  },
  { id: "system", label: "System", example: "Driftnet was updated" },
]

export type PushDevice = { id: string; name: string }
export const PUSH_DEVICES: PushDevice[] = [
  { id: "d1", name: "Linux laptop · Firefox" },
]
