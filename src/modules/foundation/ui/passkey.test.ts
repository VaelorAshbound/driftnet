import { beforeEach, describe, expect, test, vi } from "vite-plus/test"
import { named, openPrompt, useDevice } from "#test/support/device.ts"
import { captureLogs } from "#test/support/logs.ts"
import { useOwner } from "#test/support/sign-in.ts"
import { sessions, verifications } from "../schema.ts"
import { withCookie } from "./cookie-turn.ts"
import { devicePasskeys } from "./device-passkeys.ts"
import { errorReporter } from "./error-reporting.ts"

// DN-18: the browser's part with our real server; only the device is made up.
const owner = useOwner()
const mine = useDevice(owner)
const { create, get, signalUnknownCredential, browser } = mine
beforeEach(() => void captureLogs())

const asked = () => {
  const controller = new AbortController()
  const onAnswered = vi.fn<() => void>()
  return {
    controller,
    onAnswered,
    ask: { signal: controller.signal, onAnswered },
  }
}

describe("with our server", () => {
  test("a question on its way with the old cookie is answered first", async () => {
    await browser(true)
    let arrive = () => {}
    const question = withCookie(
      () => new Promise<void>((resolve) => (arrive = resolve))
    )
    const signingIn = asked()
    const going = devicePasskeys.signIn(signingIn.ask)
    await vi.waitFor(() => expect(signingIn.onAnswered).toHaveBeenCalled())
    const after = vi.fn<() => void>()
    void going.then(after)
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(after).not.toHaveBeenCalled()
    arrive()
    await question
    await going
    expect(after).toHaveBeenCalledOnce()
  })

  test("add one, then sign in with it", async () => {
    const { post } = await browser(true)
    const adding = asked()
    expect(await devicePasskeys.add(adding.ask)).toEqual({ kind: "done" })
    expect(adding.onAnswered).toHaveBeenCalledOnce()
    await post("/sign-out")

    const signingIn = asked()
    expect(await devicePasskeys.signIn(signingIn.ask)).toEqual({ kind: "done" })
    expect(signingIn.onAnswered).toHaveBeenCalledOnce()
    expect(await owner.db.$count(sessions)).toBe(1)
    expect(get.mock.calls[0]?.[0].mediation).toBeUndefined()
  })

  test("offered in the field's list, it is asked for quietly", async () => {
    await browser(true)
    await devicePasskeys.add(asked().ask)
    const { ask } = asked()
    expect(await devicePasskeys.signIn(ask, { autofill: true })).toEqual({
      kind: "done",
    })
    expect(get.mock.calls[0]?.[0].mediation).toBe("conditional")
  })

  test("one Driftnet doesn't have: the device is told to forget it", async () => {
    await browser()
    expect(await devicePasskeys.signIn(asked().ask)).toEqual({
      kind: "unknown-passkey",
    })
    expect(signalUnknownCredential).toHaveBeenCalledWith({
      rpId: "app.example.com",
      credentialId: mine.device.credentialId,
    })
    // A browser that can't, or won't, changes nothing.
    signalUnknownCredential.mockRejectedValue(new Error("no"))
    expect(await devicePasskeys.signIn(asked().ask)).toEqual({
      kind: "unknown-passkey",
    })
  })

  test("a no from the server comes before the device's prompt", async () => {
    await browser()
    expect(await devicePasskeys.add(asked().ask)).toEqual({
      kind: "signed-out",
    })
    expect(create).not.toHaveBeenCalled()
  })
})

describe("when the device doesn't answer", () => {
  test.each([
    ["NotAllowedError", "cancelled"],
    ["AbortError", "cancelled"],
    ["InvalidStateError", "here-already"],
  ])("%s: %s", async (name, kind) => {
    const report = vi.spyOn(errorReporter, "report").mockResolvedValue("1")
    await browser(true)
    create.mockRejectedValue(named(name))
    const { ask, onAnswered } = asked()
    expect(await devicePasskeys.add(ask)).toEqual({ kind })
    expect(onAnswered).not.toHaveBeenCalled()
    expect(report).not.toHaveBeenCalled()
  })

  test("an error we don't know is reported", async () => {
    const report = vi.spyOn(errorReporter, "report").mockResolvedValue("1")
    await browser()
    get.mockRejectedValue(named("DataError"))
    expect(await devicePasskeys.signIn(asked().ask)).toEqual({ kind: "failed" })
    expect(report).toHaveBeenCalledOnce()
  })

  test("a browser without passkeys isn't asked, nor is the server", async () => {
    await browser()
    vi.stubGlobal("PublicKeyCredential", undefined)
    expect(await devicePasskeys.signIn(asked().ask)).toEqual({
      kind: "no-passkeys",
    })
    expect(await devicePasskeys.add(asked().ask)).toEqual({
      kind: "no-passkeys",
    })
    expect(mine.visits).toEqual([])
  })
})

describe("cancelling", () => {
  test("closes the device's prompt", async () => {
    await browser()
    get.mockImplementation(openPrompt)
    const { ask, controller } = asked()
    const answer = devicePasskeys.signIn(ask)
    await vi.waitFor(() => expect(get).toHaveBeenCalledOnce())
    controller.abort()
    expect(await answer).toEqual({ kind: "cancelled" })
  })

  test("before the prompt opens, it never does", async () => {
    await browser()
    const { ask, controller } = asked()
    const answer = devicePasskeys.signIn(ask)
    controller.abort()
    expect(await answer).toEqual({ kind: "cancelled" })
    expect(get).not.toHaveBeenCalled()
  })

  test("one that is over doesn't close the next one's", async () => {
    await browser()
    const first = asked()
    await devicePasskeys.signIn(first.ask)
    get.mockImplementation(openPrompt)
    const second = asked()
    const answer = devicePasskeys.signIn(second.ask)
    await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2))
    first.controller.abort()
    expect(get.mock.lastCall?.[0].signal.aborted).toBe(false)
    second.controller.abort()
    await answer
  })
})

test("the device is told to stop offering a passkey you removed", async () => {
  await mine.browser()
  await devicePasskeys.forget("credential-1")
  expect(mine.signalUnknownCredential).toHaveBeenCalledExactlyOnceWith({
    rpId: "app.example.com",
    credentialId: "credential-1",
  })
})

test("what this browser can do", async () => {
  expect(await devicePasskeys.canAutofill()).toBe(true)
  expect(await devicePasskeys.checksFingers()).toBe(true)
  vi.stubGlobal("PublicKeyCredential", undefined)
  expect(await devicePasskeys.canAutofill()).toBe(false)
  expect(await devicePasskeys.checksFingers()).toBe(false)
})

test("a challenge that was too long ago", async () => {
  await browser(true)
  await devicePasskeys.add(asked().ask)
  const { ask, onAnswered } = asked()
  onAnswered.mockImplementation(() => mine.visits.push("answered"))
  const finger = get.getMockImplementation()
  get.mockImplementation(async (wanted) => {
    await owner.db.delete(verifications)
    return finger?.(wanted)
  })
  expect(await devicePasskeys.signIn(ask)).toEqual({ kind: "expired" })
  expect(mine.visits.slice(-2)).toEqual([
    "answered",
    "/api/auth/passkey/verify-authentication",
  ])
})

test("two asked at once: the last one's challenge is the one that stays", async () => {
  await browser(true)
  await devicePasskeys.add(asked().ask)
  const after = (ms: number) =>
    new Promise((resolve) => setTimeout(resolve, ms))
  // The first one's takes long, and so does the finger: it may not arrive
  // while the second one waits for that.
  const send = globalThis.fetch
  let slow = 50
  vi.stubGlobal("fetch", async (...sent: Parameters<typeof fetch>) => {
    const wait = slow
    slow = 0
    await after(wait)
    return send(...sent)
  })
  const finger = get.getMockImplementation()
  get.mockImplementation((wanted) => after(100).then(() => finger?.(wanted)))
  const first = asked()
  const early = devicePasskeys.signIn(first.ask, { autofill: true })
  first.controller.abort()
  const last = devicePasskeys.signIn(asked().ask)
  expect(await early).toEqual({ kind: "cancelled" })
  expect(await last).toEqual({ kind: "done" })
})
