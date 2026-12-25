import { expect, test, vi } from "vite-plus/test"
import { useSettingsPages } from "#test/support/settings-page.ts"
import { linesOf, settingsListPage, TRY_AGAIN } from "./settings-list-page.ts"

// DN-22: what the list of sections does. How it looks: the browser tests.
const open = useSettingsPages()

test("didn't come: Retry; signed out: the sign-in page", async () => {
  const { api, show, server } = await open()
  const list = settingsListPage({ api })
  server.works = false
  const { replace, connect } = show(list)
  await vi.waitUntil(() => list.state().failed)
  list.tryAgain()
  await vi.waitUntil(() => list.state().focus !== null)
  expect(list.state().focus).toEqual({ field: TRY_AGAIN })
  server.works = true
  list.tryAgain()
  await vi.waitUntil(() => list.state().focus?.field === "main")
  expect(list.state().settings).not.toBeNull()
  // What is there stays when the next look fails.
  server.works = false
  connect(false)
  expect(list.state().offline).toBe(true)
  connect(true)
  await vi.waitUntil(() => !list.state().offline)
  expect(list.state().failed).toBe(false)
  server.works = true
  server.signedIn = false
  list.tryAgain()
  await vi.waitUntil(() => replace.mock.calls.length > 0)
  expect(replace).toHaveBeenCalledOnce()
})

test("is drawn again when something changed, until it is gone", async () => {
  const { api } = await open()
  const list = settingsListPage({ api })
  const listDrawn = vi.fn<() => void>()
  const stopList = list.subscribe(listDrawn)
  list.tryAgain()
  expect(listDrawn).toHaveBeenCalledOnce()
  stopList()
  await vi.waitUntil(() => list.state().settings !== null)
  expect(listDrawn).toHaveBeenCalledOnce()
})

test("the next visit starts without the focus of the last one", async () => {
  const { api, show, server } = await open()
  const list = settingsListPage({ api })
  server.works = false
  const { stop } = show(list)
  await vi.waitUntil(() => list.state().failed)
  list.tryAgain()
  await vi.waitUntil(() => list.state().focus !== null)
  stop()
  show(list)
  expect(list.state().focus).toBeNull()
})

test("a line per section, and never an older version", async () => {
  const { ours } = await open()
  const list = settingsListPage()
  const goals = { monthlyTargetsCents: [300_000] }
  list.saved("goals", goals, 1)
  expect(list.state().settings).toBeNull()
  const before = await ours.settings.get()
  list.put(before)
  list.saved("goals", goals, 1)
  list.saved("legal", { legalName: "Jordan Sample" }, 1)
  list.put(before)
  const { settings } = list.state()
  expect(settings?.goals).toEqual({ value: goals, version: 1 })
  expect(settings?.isLegalNameSet).toBe(true)
  expect(linesOf(settings ?? before).map(({ line }) => line)).toEqual([
    null,
    "Only in proposals, contracts and invoices.",
    null,
    null,
    "$3,000 a month",
    null,
  ])
})
