import { RouterContextProvider } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { commands, page as screen } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { anyRouter } from "#test/support/any-router.ts"
import type { Id } from "#/lib/ids.ts"
import type { JobRun } from "../../contract.ts"
import type { callApi } from "../rpc-call.ts"
import { jobsPage } from "./jobs-page.ts"
import RunDetails from "./run-details.tsx"
import RunList from "./run-list.tsx"

// DN-21: how the Jobs pages look, and where the focus goes. What each answer
// does: jobs-page.test.ts.
afterEach(async () => {
  vi.restoreAllMocks()
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})
beforeEach(() => screen.viewport(412, 1500))

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000)
const run = (runId: string, minutes: number, more: Partial<JobRun> = {}) => ({
  runId: runId as Id<"JobRun">,
  jobId: "radar.look",
  title: "Find new places",
  status: "done" as const,
  attempt: 1,
  maxAttempts: 5,
  createdAt: ago(minutes),
  dueAt: ago(minutes),
  startedAt: ago(minutes),
  endedAt: ago(minutes),
  summary: "3 new places in Larkhaven.",
  errorCode: null,
  errorText: null,
  isDismissed: false,
  ...more,
})
const failed = (runId: string, minutes: number, more: Partial<JobRun> = {}) =>
  run(runId, minutes, {
    status: "failed",
    attempt: 5,
    summary: null,
    errorCode: "TIMEOUT",
    errorText: "The site didn’t answer in time.",
    ...more,
  })
const FAILED_ID = "01a2a9f0-d8a4-7fff-97b6-0206380ecd60"
const EVERY_KIND: JobRun[] = [
  run("1", 1, { status: "running", attempt: 2, endedAt: null }),
  run("2", 2, { status: "queued", attempt: 0, startedAt: null }),
  run("3", 3, {
    status: "queued",
    dueAt: ago(-5),
    errorText: "No answer yet.",
  }),
  failed(FAILED_ID, 4),
  failed("5", 5, { isDismissed: true }),
  run("6", 6, { status: "skipped", summary: "No key for the maps yet." }),
  run("7", 60 * 24 * 3, { title: "Clean up", jobId: "foundation.clean-up" }),
]

type Asked = Parameters<typeof callApi>[0]

/** The page, and a server with these runs. */
function jobs(runs: JobRun[], page?: (of: typeof callApi) => ReactNode) {
  const server = { runs, works: true, conflict: false }
  const change = (runId: string, more: Partial<JobRun>) => {
    if (server.conflict) return { kind: "conflict" } as const
    server.runs = server.runs.map((one) =>
      one.runId === runId ? { ...one, ...more } : one
    )
    return server.runs.find((one) => one.runId === runId)
  }
  const ours = {
    jobs: {
      overview: async () => ({
        needsYou: server.runs.filter(
          (one) => one.status === "failed" && !one.isDismissed
        ).length,
        unfinished: 0,
        quietForMs: 60_000,
        jobs: [
          {
            jobId: "radar.look",
            title: "Find new places",
            schedule: { every: "hour", nextAt: ago(-60) },
          },
        ],
      }),
      list: async ({ only }: { only?: string }) => ({
        items: only
          ? server.runs.filter((one) => one.status === "failed")
          : server.runs,
        nextCursor: null,
      }),
      get: async ({ runId }: { runId: string }) =>
        server.runs.find((one) => one.runId === runId),
      retry: async ({ runId }: { runId: string }) =>
        change(runId, { status: "queued", attempt: 0, errorText: null }),
      dismiss: async (input: { runId: string; isDismissed: boolean }) =>
        change(input.runId, { isDismissed: input.isDismissed }),
    },
  }
  const api = (async (ask: Asked) => {
    if (!server.works) return { kind: "failed" }
    const value = await ask(ours as never)
    const isNo = value !== null && typeof value === "object" && "kind" in value
    return isNo ? value : { kind: "done", value }
  }) as typeof callApi
  const list = jobsPage({ api })
  const first = render(
    <RouterContextProvider router={anyRouter()}>
      <div className="flex flex-col gap-3 p-4">
        <h1>Jobs</h1>
        {page ? page(api) : <RunList page={list} />}
      </div>
    </RouterContextProvider>
  )
  return { el: first.parentElement as HTMLElement, server }
}

const button = (name: string | RegExp) =>
  screen.getByRole("button", { name, exact: true })
const title = () => screen.getByRole("heading", { name: "Runs", exact: true })
const link = (name: RegExp) => screen.getByRole("link", { name })

test("the list, in both themes: axe, and contrast as drawn", async () => {
  const { el } = jobs(EVERY_KIND)
  await expect.element(button("Retry Find new places")).toBeVisible()
  await commands.emulateMedia({ reducedMotion: "reduce" })
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  await wallpaperReady()
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    await screen.screenshot({
      path: `../../../../../.vitest/jobs-${theme}.png`,
    })
    expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
  }
})

test("no connection: each button says why it is off", async () => {
  const { el } = jobs(EVERY_KIND)
  await expect.element(button("Retry Find new places")).toBeVisible()
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  window.dispatchEvent(new Event("offline"))
  for (const name of ["Retry Find new places", "Dismiss Find new places"])
    await expect
      .element(button(name))
      .toHaveAccessibleDescription(/need a connection/)
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
})

test("one run, in both themes: axe, and contrast as drawn", async () => {
  const { el } = jobs(EVERY_KIND, (api) => (
    <RunDetails runId={FAILED_ID} page={jobsPage({ api, runId: FAILED_ID })} />
  ))
  await expect.element(button("Copy")).toBeVisible()
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  await wallpaperReady()
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    await screen.screenshot({ path: `../../../../../.vitest/run-${theme}.png` })
    expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
  }
})

test("a run tried again: its button is gone, the focus is on the run", async () => {
  jobs([failed("1", 1), run("2", 2)])
  await button("Retry Find new places").click()
  await expect.element(link(/Queued · starts soon/)).toHaveFocus()
})

test("dismissed and back with one button, which keeps the focus", async () => {
  jobs([failed("1", 1)])
  await button("Dismiss Find new places").click()
  await expect.element(button("Undo dismiss Find new places")).toHaveFocus()
  await button("Undo dismiss Find new places").click()
  await expect.element(button("Dismiss Find new places")).toHaveFocus()
})

test("another device was faster: said by the run, and read out", async () => {
  const { server } = jobs([failed("1", 1)])
  server.conflict = true
  await button("Retry Find new places").click()
  const words = "This run already started again, from another device."
  await expect
    .element(screen.getByRole("status").getByText(words))
    .toBeInTheDocument()
  await expect
    .element(screen.getByRole("paragraph").getByText(words))
    .toBeVisible()
})

test("nothing under Failed: back to all, with the focus on the list", async () => {
  jobs([run("1", 1)])
  await screen.getByText("Failed", { exact: true }).click()
  await button("Clear filter").click()
  await expect.element(title()).toHaveFocus()
  await expect.element(link(/3 new places/)).toBeVisible()
})

test("a list that didn't come, and then did", async () => {
  const { server } = jobs([run("1", 1)])
  server.works = false
  await screen.getByText("Failed", { exact: true }).click()
  await expect.element(screen.getByRole("alert")).toBeVisible()
  await button("Try again").click()
  await expect.element(button("Try again")).toHaveFocus()
  server.works = true
  await button("Try again").click()
  await expect.element(title()).toHaveFocus()
})

test("at 320px, with long words, nothing sticks out", async () => {
  await screen.viewport(320, 1500)
  const { el } = jobs([
    failed("1", 1, { title: "Averyveryverylongjobnamewithoutspaces again" }),
    ...EVERY_KIND,
  ])
  await expect.element(title()).toBeVisible()
  await vi.waitFor(() => expect(el.querySelectorAll("li")).toHaveLength(8))
  const root = document.documentElement
  expect(root.scrollWidth).toBeLessThanOrEqual(320)
})
