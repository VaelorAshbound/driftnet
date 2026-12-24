import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { confirmFlow, link, resetFlow } from "./link-flows.ts"

// DN-19: the pages links in our mails lead to, without their looks
// (links.browser.test.tsx) or the real server (e2e/account.spec.ts).
const TOKEN = "a".repeat(64)
const GOOD = "a better horse battery"

const server =
  vi.fn<
    (request: string | Request, init?: { body: string }) => Promise<Response>
  >()
beforeEach(() => {
  server.mockReset()
  vi.stubGlobal("fetch", server)
  vi.stubGlobal("window", address)
})
afterEach(() => vi.unstubAllGlobals())

/** The page's address, as the link in the mail has it. */
const address = Object.assign(new EventTarget(), {
  location: { origin: "https://app.example.test", hash: `#${TOKEN}` },
})

const typed = (password: string) => {
  const form = new FormData()
  form.set("new-password", password)
  return form
}

test("another link in the same tab is noticed, until nobody looks", () => {
  const changed = vi.fn<() => void>()
  const leave = link.onChange(changed)
  expect(link.token()).toBe(TOKEN)
  address.dispatchEvent(new Event("hashchange"))
  leave()
  address.dispatchEvent(new Event("hashchange"))
  expect(changed).toHaveBeenCalledOnce()
})

describe("a new password", () => {
  test("goes with the link's token, and then the page leaves", async () => {
    const onSaved = vi.fn<() => void>()
    const flow = resetFlow(onSaved)
    server.mockResolvedValueOnce(Response.json({ status: true }))
    await flow.send(typed(GOOD))
    expect(server.mock.calls[0]?.[0]).toBe("/api/auth/reset-password")
    expect(JSON.parse(server.mock.calls[0]?.[1]?.body ?? "")).toEqual({
      newPassword: GOOD,
      token: TOKEN,
    })
    expect(onSaved).toHaveBeenCalledOnce()
    expect(flow.state().busy).toBe(true)
  })

  test("too short: told each time, never sent, and gone once it is right", async () => {
    const flow = resetFlow(() => {})
    const text = "Use at least 12 characters."
    await flow.send(typed("short"))
    expect(flow.state().problem).toMatchObject({ text, nth: 1 })
    await flow.send(typed("short"))
    expect(flow.state().problem).toMatchObject({ text, nth: 2 })
    expect(server).not.toHaveBeenCalled()
    server.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await flow.send(typed(GOOD))
    expect(flow.state()).toMatchObject({ problem: null, trouble: "failed" })
  })

  test("its problem speaks up only when the focus is there already", async () => {
    let focused = "new-password"
    const flow = resetFlow(
      () => {},
      () => focused
    )
    await flow.send(typed("short"))
    expect(flow.state().problem?.aloud).toBe(true)
    focused = "some-button"
    await flow.send(typed("short"))
    expect(flow.state().problem?.aloud).toBe(false)
  })

  test("a link that no longer works is remembered as that one", async () => {
    const onSaved = vi.fn<() => void>()
    const flow = resetFlow(onSaved)
    server.mockResolvedValueOnce(
      Response.json({ code: "INVALID_TOKEN" }, { status: 400 })
    )
    await flow.send(typed(GOOD))
    expect(flow.state()).toMatchObject({ expired: TOKEN, busy: false })
    expect(onSaved).not.toHaveBeenCalled()
  })
})

describe("a yes to a new email", () => {
  test.each(["sent-to-new", "changed", "expired"] as const)(
    "%s",
    async (result) => {
      const flow = confirmFlow()
      server.mockResolvedValueOnce(Response.json({ json: { result } }))
      await flow.send()
      expect(flow.state().result).toEqual({ result, token: TOKEN })
      const [request] = server.mock.calls[0] ?? []
      const sent = request as Request
      // In the body, never in the address.
      expect(sent.url).not.toContain(TOKEN)
      expect(await sent.json()).toEqual({ json: { token: TOKEN } })
    }
  )

  test("no answer: it can be tried again", async () => {
    const flow = confirmFlow()
    server.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await flow.send()
    expect(flow.state()).toMatchObject({
      busy: false,
      trouble: "failed",
      result: null,
    })
  })

  test("nor its own code, after a deploy: only a reload helps", async () => {
    vi.doMock("../rpc-call.ts", () => {
      throw new TypeError("Failed to fetch dynamically imported module")
    })
    const flow = confirmFlow()
    await flow.send()
    expect(flow.state()).toMatchObject({ busy: false, trouble: "not-loaded" })
    expect(server).not.toHaveBeenCalled()
    vi.doUnmock("../rpc-call.ts")
  })
})
