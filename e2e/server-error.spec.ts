import { expect, test } from "@playwright/test"
import { expectServerLogged, rawErrors } from "./support/server-log"

// DN-14 T5: src/start.ts on the built Worker. No screen has a loader or a
// server function yet, so this calls one that doesn't exist: Start itself
// throws, and would send its error along.
const NOWHERE = "/_serverFn/no-such-function"
const call = (site: string) => ({
  headers: { "sec-fetch-site": site, "x-tsr-serverfn": "true" },
})

test("a server error's text stays on the server, which logs it", async ({
  request,
}) => {
  const answer = await request.post(NOWHERE, call("same-origin"))
  const id = answer.headers()["x-request-id"] ?? "none"
  const line = await expectServerLogged("foundation.page.failed", id)
  const reason = /message: '([^']+)'/.exec(line)?.[1] ?? "no reason"
  expect(reason).toMatch(/not found/)
  expect(await answer.text()).not.toContain(reason)
  // What it says instead leads to that line.
  expect(await answer.text()).toContain(id)
})

test("Start's own print of it doesn't reach the log (DN-39)", async ({
  request,
}) => {
  const answer = await request.post(NOWHERE, call("same-origin"))
  await expectServerLogged(
    "foundation.request.completed",
    answer.headers()["x-request-id"] ?? "none"
  )
  expect(rawErrors()).toEqual([])
})

test("no other site can call a server function", async ({ request }) => {
  for (const site of ["cross-site", "same-site", "none"])
    expect((await request.post(NOWHERE, call(site))).status(), site).toBe(403)
})
