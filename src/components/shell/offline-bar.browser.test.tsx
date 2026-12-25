import { afterEach, describe, expect, test } from "vite-plus/test"
import { page } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  inTheme,
  lineCount,
  render,
  slot,
  worstContrast,
} from "#test/browser/harness.ts"
import {
  type Connection,
  connection,
} from "#/modules/foundation/ui/connection.ts"
import { OfflineBar } from "./offline-bar.tsx"

// DN-26: how the bar looks. What it says: offline-bar.test.tsx.
afterEach(() => inTheme("light"))

const AT = new Date(2026, 11, 24, 14, 5).getTime()

async function show(state: Connection, width = 380) {
  const of = {
    ...connection,
    state: () => state,
    subscribe: () => () => {},
  }
  const el = render(
    <div style={{ width }}>
      <OfflineBar of={of} />
    </div>
  )
  const bar = slot(el, "alert")
  await finished(bar)
  return bar
}

const STATES: Record<string, Connection> = {
  "with a time": { is: "offline", loadedAt: AT },
  "with nothing loaded": { is: "offline", loadedAt: null },
  "a server that doesn't answer": { is: "silent", loadedAt: AT },
  "back online": { is: "back", loadedAt: null },
}

describe.each(Object.entries(STATES))("%s", (name, state) => {
  test("no axe violations in either theme", async () => {
    expect(await axeBoth(await show(state))).toEqual({ light: [], dark: [] })
  })

  test.each(["light", "dark"] as const)("easy to read in %s", async (theme) => {
    await inTheme(theme)
    const bar = await show(state)
    await page.screenshot({
      element: bar,
      path: `../../../.vitest/offline-${name.replaceAll(/\W+/g, "-")}-${theme}.png`,
    })
    expect(await worstContrast(bar)).toBeGreaterThanOrEqual(4.5)
  })
})

test.each([300, 380])("nothing sticks out at %d pixels", async (width) => {
  const bar = await show({ is: "offline", loadedAt: AT }, width)
  expect(bar.scrollWidth).toBeLessThanOrEqual(bar.clientWidth)
  const again = page.getByRole("button", { name: "Try now" }).element()
  expect(lineCount(again)).toBe(1)
  expect(again.getBoundingClientRect().height).toBeGreaterThanOrEqual(44)
})
