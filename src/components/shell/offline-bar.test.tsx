import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import {
  type Connection,
  connection,
} from "#/modules/foundation/ui/connection.ts"
import { OfflineBar } from "./offline-bar.tsx"

// DN-26: what the bar says. How it looks: offline-bar.browser.test.tsx.
const draw = (state: Connection) =>
  renderToString(
    <OfflineBar of={{ ...connection, first: () => state }} />
  ).replaceAll("<!-- -->", "")

test("with a connection it isn't there", () => {
  expect(draw({ is: "online", loadedAt: 5 })).toBe("")
})

test("a screen that says it itself: no second one", () => {
  const drawn = (is: Connection["is"]) =>
    renderToString(
      <OfflineBar
        isSaid
        of={{ ...connection, first: () => ({ is, loadedAt: null }) }}
      />
    )
  expect(drawn("offline")).toBe("")
  expect(drawn("back")).not.toBe("")
})

test.each<[Connection["is"], number | null, string[]]>([
  ["offline", null, ["Offline.", "Changes need a connection.", "Try now"]],
  ["offline", Date.now(), ["Showing what was loaded at ", "Try now"]],
  ["silent", null, ["Driftnet doesn’t answer.", "Try now"]],
  ["back", null, ["Back online."]],
])("%s, %d", (is, loadedAt, words) => {
  const html = draw({ is, loadedAt })
  for (const word of words) expect(html).toContain(word)
  // The live region in the frame says it, once.
  expect(html).not.toContain("role=")
  expect(html).not.toMatch(/\sstyle=/)
})
