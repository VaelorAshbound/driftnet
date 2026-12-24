// The sections of Settings, in their order, and their fields as the page
// words them (docs/design/screens.md §3).
import { type SectionId, TITLES } from "./section-titles"

export type { SectionId }

export type FieldSpec = {
  key: string
  label: string
  type?: "url" | "time" | "money" | "multiline" | "switch" | "zone"
  autoComplete?: string
  hint?: string
  /** Characters at most, for a line of text. */
  max?: number
  /** What to say when it is empty. Without it, it may be. */
  missing?: string
}

type Section = {
  id: SectionId
  title: string
  /** What waits for it, said while it isn't set. */
  purpose: string
  fields: FieldSpec[]
}

const FOOTER = "Needed for the footer."
const TIME = "Enter a time."

export const SECTIONS: Section[] = [
  {
    id: "identity",
    title: TITLES.identity,
    purpose:
      "Outreach can’t send until this is set: every email is signed with it.",
    fields: [
      {
        key: "publicName",
        label: "Public name",
        autoComplete: "name",
        max: 80,
        missing: "Enter the name you sign with.",
      },
      {
        key: "brand",
        label: "Brand",
        autoComplete: "organization",
        max: 80,
        missing: "Enter the brand.",
      },
      { key: "portfolioUrl", label: "Portfolio", type: "url", max: 300 },
      { key: "teamUrl", label: "Team page", type: "url", max: 300 },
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
    title: TITLES.legal,
    purpose:
      "Proposals, contracts and invoices need it before they can be made.",
    fields: [
      {
        key: "legalName",
        label: "Legal name",
        hint: "Only in proposals, contracts and invoices. Never on public pages, in logs or in emails.",
        max: 200,
        missing: "Enter your legal name.",
      },
    ],
  },
  {
    id: "company",
    title: TITLES.company,
    purpose:
      "Every email and proof page ends with it. The law in most places asks for a postal address.",
    fields: [
      {
        key: "registeredName",
        label: "Registered name",
        max: 120,
        missing: FOOTER,
      },
      { key: "street", label: "Street", max: 120, missing: FOOTER },
      { key: "town", label: "Town", max: 120, missing: FOOTER },
      {
        key: "postcode",
        label: "Postcode",
        max: 20,
        hint: "Leave it empty where there are none.",
      },
      { key: "country", label: "Country", max: 80, missing: FOOTER },
      { key: "teamLine", label: "Team line", max: 160 },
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
    title: TITLES.offers,
    purpose:
      "Drafts quote from these. Without them, a draft can’t name a price.",
    fields: [],
  },
  {
    id: "goals",
    title: TITLES.goals,
    purpose: "Deals measures the month against these.",
    fields: [
      {
        key: "first",
        label: "First goal, dollars a month",
        type: "money",
        missing: "Enter at least a first goal.",
      },
      { key: "second", label: "Second goal, dollars a month", type: "money" },
      { key: "third", label: "Third goal, dollars a month", type: "money" },
    ],
  },
  {
    id: "schedule",
    title: TITLES.schedule,
    purpose: "Quiet hours and the send window come from here.",
    fields: [
      {
        key: "timeZone",
        label: "Time zone",
        type: "zone",
        missing: "Pick a time zone from the list.",
      },
      { key: "quietStart", label: "Quiet from", type: "time", missing: TIME },
      { key: "quietEnd", label: "Quiet until", type: "time", missing: TIME },
      { key: "sendStart", label: "Send from", type: "time", missing: TIME },
      { key: "sendEnd", label: "Send until", type: "time", missing: TIME },
    ],
  },
]

/** One field of an offer: `offer 1, from`. */
export const OFFER_FIELDS = [
  { key: "name", label: "Name", max: 80 },
  { key: "from", label: "From, dollars", type: "money" },
  { key: "to", label: "To, dollars", type: "money" },
  { key: "fromDays", label: "Days, from", type: "days" },
  { key: "toDays", label: "Days, to", type: "days" },
] as const

export const sectionOf = (id: string) => SECTIONS.find((one) => one.id === id)
