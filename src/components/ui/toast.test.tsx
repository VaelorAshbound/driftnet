import type { ToastManagerEvent } from "@base-ui/react/toast"
import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import {
  createToastManager,
  ToastItem,
  ToastList,
  ToastProvider,
  Toaster,
  ToastViewport,
} from "./toast"

function item(type?: string) {
  return renderToString(
    <ToastProvider>
      <ToastItem
        toast={{
          id: "t1",
          title: "Offer removed.",
          type,
          actionProps: { children: "Undo" },
        }}
      />
    </ToastProvider>
  )
}

// DN-13 T8, on the server: the Toaster renders the page and nothing of
// its own (the portal waits for the browser), so no style attribute.
describe("Toaster renders on the server", () => {
  test("the page only", () => {
    const html = renderToString(
      <Toaster>
        <p>Offers</p>
      </Toaster>
    )
    expect(html).toBe("<p>Offers</p>")
  })

  test("the list is empty: the server holds no toasts", () => {
    const html = renderToString(
      <ToastProvider>
        <ToastList />
      </ToastProvider>
    )
    expect(html).toBe("")
  })

  test("the viewport: a polite region named Notifications, no style", () => {
    const html = renderToString(
      <ToastProvider>
        <ToastViewport />
      </ToastProvider>
    )
    expect(html).toMatch(
      /^<div [^>]*role="region" aria-live="polite"[^>]*aria-label="Notifications"/
    )
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("a toast alone writes Base UI's style: keep it in the Toaster", () => {
    // Base UI puts the stack and swipe variables in a style attribute,
    // which the CSP blocks in server HTML; the Toaster's portal renders
    // toasts in the browser only (above).
    expect(item()).toMatch(/<div [^>]*style="[^"]*--toast-index/)
  })
})

describe("how long a toast stays (WCAG 2.2.1)", () => {
  const undo = { title: "Removed.", actionProps: { children: "Undo" } }
  const plain = { title: "Saved." }

  /** What Base UI is told to show. */
  function told(use: (manager: ReturnType<typeof createToastManager>) => void) {
    const manager = createToastManager()
    const events: ToastManagerEvent["options"][] = []
    manager[" subscribe"](({ options }) => events.push(options))
    use(manager)
    return events[0]
  }

  // undefined is Base UI's own 5 seconds.
  test.each([
    ["with an action, until it is closed", undo, 0],
    ["also when its timeout is undefined", { ...undo, timeout: undefined }, 0],
    ["a timeout asked for wins", { ...undo, timeout: 900 }, 900],
    ["without an action, 5 seconds", plain, undefined],
    ["its action taken away: 5 seconds", { actionProps: undefined }, undefined],
  ])("%s", async (_, options, timeout) => {
    const saved = Promise.resolve("offer")
    const added = told((manager) => manager.add(options))
    const updated = told((manager) => manager.update("t1", options))
    const later = told((manager) => manager.update("t1", () => options))
    const promised = told((manager) =>
      manager.promise(saved, {
        loading: "Removing",
        success: options,
        error: () => options,
      })
    )
    expect([
      added.timeout,
      updated.updates.timeout,
      later.updates({}).timeout,
      promised.success.timeout,
      promised.error(new Error("offline")).timeout,
    ]).toEqual([timeout, timeout, timeout, timeout, timeout])
  })

  test("an update that doesn't speak of the action leaves the timer", () => {
    const given = (options: object) =>
      Object.hasOwn(
        told((manager) => manager.update("t1", options)).updates,
        "timeout"
      )
    expect([given({ actionProps: undefined }), given(plain)]).toEqual([
      true,
      false,
    ])
  })

  test.each([
    ["options", { title: "Saved." }, { title: "Saved." }],
    ["plain words", "Saved.", { description: "Saved." }],
  ])(
    "a promise's loading action goes once it settles: %s",
    (_, said, shown) => {
      const promised = told((manager) =>
        manager.promise(Promise.resolve(), {
          loading: { title: "Saving", actionProps: { children: "Cancel" } },
          success: said,
          error: () => said,
        })
      )
      const plain = { ...shown, actionProps: undefined, timeout: undefined }
      expect([promised.success, promised.error()]).toStrictEqual([plain, plain])
    }
  )

  test("a promise's plain words stay as they are", () => {
    const promised = told((manager) =>
      manager.promise(Promise.resolve(), {
        loading: "Saving",
        success: "Saved.",
        error: () => "Not saved.",
      })
    )
    expect([promised.loading, promised.success, promised.error()]).toEqual([
      "Saving",
      "Saved.",
      "Not saved.",
    ])
  })
})

describe("ToastItem, one toast in the standard layout", () => {
  test("title, then Undo, then a close button screen readers can find", () => {
    const html = item()
    const order = ["toast-title", "toast-action", "toast-close"].map((part) =>
      html.indexOf(`data-slot="${part}"`)
    )
    expect(order.every((at) => at > 0)).toBe(true)
    expect(order).toEqual([...order].sort((a, b) => a - b))
    expect(html).toMatch(/data-slot="toast-close" [^>]*aria-hidden="false"/)
  })

  test.each(["success", "info", "warning", "error", "loading"])(
    "%s: an icon, hidden from screen readers (the title says it)",
    (type) => {
      expect(item(type)).toMatch(
        /data-slot="toast-icon"[^>]*><svg [^>]*aria-hidden="true"/
      )
    }
  )

  test.each([undefined, "celebration"])("type %s: no icon", (type) => {
    expect(item(type)).not.toContain('data-slot="toast-icon"')
  })

  test("loading spins, and only pulses under reduced motion", () => {
    expect(item("loading")).toContain(
      'class="animate-spin motion-reduce:animate-pulse"'
    )
  })
})
