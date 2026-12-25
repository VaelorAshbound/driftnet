import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { STATES, type StateName } from "#test/support/costs-view.ts"
import { costsPage } from "./costs-page.ts"
import CostsScreen from "./costs-screen.tsx"

// DN-25: what each state draws, without a browser.
function draw(name?: StateName) {
  const page = costsPage()
  const state = { ...page.state(), ...(name && STATES[name]) }
  const given = { ...page, state: () => state }
  return renderToString(
    <CostsScreen {...(name && { page: given })} />
  ).replaceAll("<!-- -->", "")
}

test("on the server it says that it loads", () => {
  const html = draw()
  expect(html).toContain("Loading costs")
  expect(html).not.toMatch(/\sstyle=/)
})

test.each<[StateName, string[], string[]]>([
  [
    "ready",
    [
      "Costs loaded.",
      "$23.40</span> of $60",
      "$35.40",
      "Held while 2 AI calls finish.",
      "$0.80 of the spent amount is the most it can be",
      "At this pace: about $50 by 31 December",
      "Change the cap",
      "Browser runs",
      "Outreach: draft first email",
      "November 2026",
    ],
    ["AI pauses until", "Set a cap"],
  ],
  [
    "nothing spent",
    ["$0.00</span> of $60", "Change the cap"],
    ["By service", "By AI task", "Held while", "At this pace", "<select"],
  ],
  [
    "no cap",
    ["No monthly cap", "the limit is $0", "Set a cap"],
    ["is spent this month", "This month"],
  ],
  [
    "near",
    [
      "82% of the cap is used",
      "AI pauses when the next call might not fit under $60, until 1 January.",
      "an AI call finishes",
    ],
    ["Raise the cap"],
  ],
  [
    "reached",
    ["AI is paused until 1 January", "Raise the cap", "fill-destructive"],
    ["At this pace", "Held while"],
  ],
  ["set the cap", ["Save cap", "Cancel", 'value="75"'], ["AI pauses as soon"]],
  [
    "below what is spent",
    ["$23.40 is already spent this month, so AI pauses as soon as you save."],
    [],
  ],
  ["not a cap", ["Up to $1,000 a month.", 'aria-invalid="true"'], []],
  ["saving", ["Saving…", "readOnly"], ["Save cap"]],
  ["saved", ["Cap saved: $60 a month."], ["Save cap"]],
  [
    "changed elsewhere",
    [
      "The cap changed on another device: $80.",
      "Keep mine ($75)",
      "Use theirs ($80)",
    ],
    ["Cancel"],
  ],
  [
    "last month",
    ["$41.12", "was never found out.", "Showing November 2026."],
    ["Change the cap", " of $60", "it waits for"],
  ],
  [
    "another month on its way",
    [
      "Loading November 2026…",
      '<option data-slot="native-select-option" class="bg-[Canvas] text-[CanvasText]" value="2026-11" selected="">',
    ],
    ["Showing"],
  ],
  [
    "another month didn't load",
    ["November 2026 didn’t load. Try again.", "This month"],
    [],
  ],
  ["offline", ["need a connection"], []],
  ["didn't load", ["Costs didn’t load.", "Try again"], ["This month"]],
  ["loading", ["Loading costs"], ["This month"]],
])("%s", (name, there, not) => {
  const html = draw(name)
  for (const text of there) expect(html).toContain(text)
  for (const text of not) expect(html).not.toContain(text)
  expect(Object.keys(STATES)).toHaveLength(17)
})
