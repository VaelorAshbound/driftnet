import { describe, expect, test, vi } from "vite-plus/test"
import { aLead } from "#test/support/a-lead.ts"
import { keysChoice, listenForKeys, onKey } from "./keys.ts"
import { ofLead, openOf, pointed, rowOf, SEARCH } from "./places.ts"
import { START } from "./state.ts"

// DN-70: the keys of the Leads list. In a browser: lead-list.browser.test.tsx.
const rows = [1, 2, 3].map((nth) => aLead({ leadId: `lead ${nth}` as never }))

function pressed(
  key: string,
  {
    focused = "",
    peeked = undefined as string | undefined,
    over = false,
    isWide = true,
    isTyping = false,
    isInRow = false,
    unseen = 0,
    ...held
  } = {}
) {
  const focus = vi.fn<(id: string) => void>()
  const click = vi.fn<(id: string) => void>()
  const page = {
    decide: vi.fn<(leadId: string, to: string) => undefined>(),
    undo: vi.fn<() => Promise<void>>(async () => {}),
    state: () => ({ ...START, rows, unseen }),
  }
  const event = {
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    repeat: false,
    ...held,
    key,
    target: { closest: () => (isTyping ? {} : null) } as unknown as EventTarget,
    preventDefault: vi.fn<() => void>(),
  }
  onKey(event, {
    page,
    peeked,
    isWide: () => isWide,
    document: {
      activeElement: {
        id: focused && !isInRow ? rowOf(focused) : "",
        closest: () => (focused ? { id: rowOf(focused) } : null),
      } as unknown as Element,
      querySelector: () => (over ? {} : null) as Element | null,
      getElementById: (id) =>
        id === rowOf("")
          ? null
          : ({
              focus: () => focus(id),
              click: () => click(id),
              scrollIntoView: () => {},
            } as unknown as HTMLElement),
    },
  })
  return { page, focus, click, event }
}

describe("a key", () => {
  test.each([
    ["j", "", "lead 1"],
    ["J", "lead 1", "lead 2"],
    ["k", "lead 3", "lead 2"],
    ["k", "", "lead 1"],
  ])("%s, from “%s”: to “%s”", (key, focused, to) => {
    const { focus, event } = pressed(key, { focused })
    expect(focus).toHaveBeenCalledExactlyOnceWith(rowOf(to))
    expect(event.preventDefault).toHaveBeenCalledOnce()
  })

  test("at either end it stays where it is", () => {
    expect(pressed("j", { focused: "lead 3" }).focus).not.toHaveBeenCalled()
    expect(pressed("k", { focused: "lead 1" }).focus).not.toHaveBeenCalled()
  })

  test("Enter opens the lead whose row has the focus", () => {
    const { click, event } = pressed("Enter", { focused: "lead 2" })
    expect(click).toHaveBeenCalledExactlyOnceWith(openOf("lead 2"))
    expect(event.preventDefault).toHaveBeenCalledOnce()
  })

  test("Enter on something in a row, or in none, is not ours", () => {
    for (const where of [{ focused: "lead 2", isInRow: true }, {}]) {
      const { click, event } = pressed("Enter", where)
      expect(click).not.toHaveBeenCalled()
      expect(event.preventDefault).not.toHaveBeenCalled()
    }
  })

  test("new ones that wait on top are skipped", () => {
    const { focus } = pressed("j", { unseen: 1 })
    expect(focus).toHaveBeenCalledExactlyOnceWith(rowOf("lead 2"))
  })

  test("S and D decide about the one you see beside the list", () => {
    const { page } = pressed("s", { focused: "lead 2", peeked: "lead 3" })
    expect(page.decide).toHaveBeenCalledExactlyOnceWith("lead 3", "saved")
    const beside = pressed("d", { peeked: "lead 3" }).page
    expect(beside.decide).toHaveBeenCalledExactlyOnceWith("lead 3", "dismissed")
    expect(pressed("s").page.decide).not.toHaveBeenCalled()
  })

  test("and the focus goes there first: from it, it finds the next one", () => {
    const { page, focus } = pressed("s", {
      focused: "lead 1",
      peeked: "lead 3",
    })
    expect(focus).toHaveBeenCalledExactlyOnceWith(rowOf("lead 3"))
    expect(focus.mock.invocationCallOrder[0]).toBeLessThan(
      page.decide.mock.invocationCallOrder[0] ?? 0
    )
    const same = pressed("d", { focused: "lead 3", peeked: "lead 3" })
    expect(same.focus).not.toHaveBeenCalled()
  })

  test("Z takes back, / goes to the search", () => {
    expect(pressed("z").page.undo).toHaveBeenCalledOnce()
    expect(pressed("/").focus).toHaveBeenCalledExactlyOnceWith(SEARCH)
  })

  test.each([
    ["with Ctrl", { ctrlKey: true }],
    ["with Cmd", { metaKey: true }],
    ["with Alt", { altKey: true }],
    ["in a field", { isTyping: true }],
    ["on a narrow window", { isWide: false }],
    ["under a sheet", { over: true }],
  ])("%s it isn’t ours", (_, more) => {
    const { page, event } = pressed("s", { peeked: "lead 1", ...more })
    expect(page.decide).not.toHaveBeenCalled()
    expect(event.preventDefault).not.toHaveBeenCalled()
  })

  test("held down, it goes on through the list, and decides nothing", () => {
    const held = { focused: "lead 1", peeked: "lead 1", repeat: true }
    expect(pressed("j", held).focus).toHaveBeenCalledOnce()
    for (const key of ["s", "d"])
      expect(pressed(key, held).page.decide).not.toHaveBeenCalled()
    expect(pressed("z", held).page.undo).not.toHaveBeenCalled()
  })

  test("any other key is the browser’s", () => {
    expect(pressed("x").event.preventDefault).not.toHaveBeenCalled()
  })
})

test("they are listened to until told to stop, for the one beside now", () => {
  const heard = new Set<(event: KeyboardEvent) => void>()
  const page = {
    decide: vi.fn<(leadId: string, to: string) => undefined>(),
    undo: async () => {},
    state: () => START,
  }
  const beside = { current: "lead 1" }
  const stop = listenForKeys(
    {
      addEventListener: (_: string, call: never) => void heard.add(call),
      removeEventListener: (_: string, call: never) => void heard.delete(call),
      matchMedia: () => ({ matches: true }),
      document: {
        activeElement: null,
        querySelector: () => null,
        getElementById: () => null,
      },
    } as never,
    page,
    beside
  )
  beside.current = "lead 2"
  const event = { key: "s", target: null, preventDefault: () => {} }
  for (const press of heard) press(event as never)
  expect(page.decide).toHaveBeenCalledExactlyOnceWith("lead 2", "saved")
  stop()
  expect(heard.size).toBe(0)
})

test("the focus in a row means its lead; anywhere else none", () => {
  const tell = vi.fn<(leadId: string) => void>()
  ofLead(tell)({ target: { closest: () => null } })
  expect(tell).not.toHaveBeenCalled()
  const closest = () => ({ id: rowOf("lead 2") }) as Element
  ofLead(tell)({ target: { closest } })
  expect(tell).toHaveBeenCalledExactlyOnceWith("lead 2")
})

test("pointing shows a lead, but not while the keyboard has another", () => {
  const tell = vi.fn<(leadId: string) => void>()
  const at = (ring: boolean) => ({
    target: {
      closest: (what: string) =>
        (what === "ul"
          ? { querySelector: () => (ring ? {} : null) }
          : { id: rowOf("lead 2") }) as unknown as Element,
    },
  })
  pointed(tell)(at(true))
  expect(tell).not.toHaveBeenCalled()
  pointed(tell)(at(false))
  expect(tell).toHaveBeenCalledExactlyOnceWith("lead 2")
})

describe("turned off", () => {
  test("is remembered on this device, and told to who listens", () => {
    const kept = new Map<string, string>()
    const store = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    }
    const choice = keysChoice(() => store)
    const heard = vi.fn<() => void>()
    const stop = choice.subscribe(heard)
    expect(choice.isOn()).toBe(true)
    choice.turn(false)
    expect(choice.isOn()).toBe(false)
    expect(heard).toHaveBeenCalledOnce()
    expect(keysChoice(() => store).isOn()).toBe(false)
    choice.flip()
    expect(keysChoice(() => store).isOn()).toBe(true)
    stop()
  })

  test("without a storage it lasts as long as the page", () => {
    const choice = keysChoice(() => {
      throw new Error("refused")
    })
    expect(choice.isOn()).toBe(true)
    choice.turn(false)
    expect(choice.isOn()).toBe(false)
  })
})
