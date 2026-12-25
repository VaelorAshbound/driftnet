import type { SpendSummary } from "#/modules/foundation/contract"
import type { CostsState } from "#/modules/foundation/ui/costs/costs-page.ts"

export const VIEW: SpendSummary = {
  month: "2026-12",
  months: ["2026-12", "2026-11"],
  asOf: new Date("2026-12-15T12:00:00Z"),
  capCents: 6000,
  version: 1,
  spentCents: 2340,
  unknownCents: 80,
  heldCents: 120,
  heldCalls: 2,
  byService: [
    { service: "openrouter", cents: 1890 },
    { service: "browser-run", cents: 310 },
    { service: "email", cents: 90 },
    { service: "neon", cents: 50 },
  ],
  byTask: [
    { task: "audit.review-design", calls: 64, cents: 1062 },
    { task: "outreach.draft-first-email", calls: 112, cents: 448 },
    { task: "inbox.sort-reply", calls: 410, cents: 380 },
  ],
}
const nothing = { byService: [], byTask: [], unknownCents: 0, heldCents: 0 }
const EMPTY = { ...VIEW, ...nothing, heldCalls: 0, spentCents: 0 }
const form = {
  text: "75",
  error: "",
  isWrong: false,
  aloud: 0,
  version: 1,
  theirs: null,
}

/** Every state of the screen, by what docs/design/screens.md calls it. */
export const STATES = {
  ready: { view: VIEW },
  "nothing spent": { view: { ...EMPTY, months: ["2026-12"] } },
  "no cap": {
    view: { ...EMPTY, capCents: 0, version: 0, months: ["2026-12"] },
  },
  near: { view: { ...VIEW, spentCents: 4920, heldCalls: 1 } },
  reached: { view: { ...VIEW, spentCents: 6000, heldCents: 0, heldCalls: 0 } },
  "set the cap": { view: VIEW, form },
  "below what is spent": { view: VIEW, form: { ...form, text: "20" } },
  "not a cap": {
    view: VIEW,
    form: {
      ...form,
      text: "1001",
      error: "Up to $1,000 a month.",
      isWrong: true,
    },
  },
  saving: { view: VIEW, form, busy: true },
  saved: { view: VIEW, said: "Cap saved: $60 a month." },
  "changed elsewhere": {
    view: { ...VIEW, capCents: 8000 },
    form: { ...form, theirs: { capCents: 8000, version: 2 } },
  },
  "last month": {
    view: { ...VIEW, month: "2026-11", spentCents: 4112 },
    picked: { month: "2026-11", is: "shown" },
  },
  "another month on its way": {
    view: VIEW,
    picked: { month: "2026-11", is: "loading" },
  },
  "another month didn't load": {
    view: VIEW,
    picked: { month: "2026-11", is: "failed" },
  },
  offline: { view: VIEW, offline: true },
  "didn't load": { failed: true },
  loading: {},
} satisfies Record<string, Partial<CostsState>>
export type StateName = keyof typeof STATES
