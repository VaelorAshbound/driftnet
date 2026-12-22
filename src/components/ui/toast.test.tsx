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
  /** The timeout Base UI is given: undefined is its own 5 seconds. */
  function timeoutOf(options: { actionProps?: object; timeout?: number }) {
    const manager = createToastManager()
    const timeouts: unknown[] = []
    manager[" subscribe"](({ options }) => timeouts.push(options.timeout))
    manager.add({ title: "Offer removed.", ...options })
    return timeouts
  }

  test("with an action, until it is closed; without, 5 seconds", () => {
    expect([
      timeoutOf({ actionProps: { children: "Undo" } }),
      timeoutOf({}),
      timeoutOf({ timeout: 900 }),
    ]).toEqual([[0], [undefined], [900]])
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
