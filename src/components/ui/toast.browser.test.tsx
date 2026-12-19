import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { Button } from "./button"
import { createToastManager, Toaster } from "./toast"

// DN-13 T8: toasts (screens.md: "Offer removed. Undo", "… dismissed.
// Undo"). tokens.md: glass with shadow-lg, radius xl, above everything
// (z 60); it arrives in 450ms on --ease-out and, under reduced motion,
// only fades (the prototype still moved its height; DN-13 does not).
// Base UI's viewport is a polite live region from the first paint, so each
// toast is read out as it arrives (the lesson of A9).
function Offers({
  manager,
  onUndo = () => {},
}: {
  manager: ReturnType<typeof createToastManager>
  onUndo?: () => void
}) {
  return (
    <Toaster toastManager={manager}>
      <div className="p-4">
        <Button
          onClick={() =>
            manager.add({
              title: "Offer removed.",
              timeout: 0,
              actionProps: { children: "Undo", onClick: onUndo },
            })
          }
        >
          Remove offer
        </Button>
      </div>
    </Toaster>
  )
}

function frames(n = 2) {
  return new Promise<void>((resolve) => {
    const step = (left: number) =>
      left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
    step(n)
  })
}

async function shown(): Promise<HTMLElement> {
  await expect
    .poll(() => document.querySelector('[data-slot="toast"]'))
    .toBeTruthy()
  await frames()
  return slot(document.body, "toast")
}

async function arrived(): Promise<HTMLElement> {
  const toast = await shown()
  await Promise.all(toast.getAnimations().map((a) => a.finished))
  return toast
}

function transitions(el: HTMLElement) {
  return el
    .getAnimations()
    .filter((a): a is CSSTransition => a instanceof CSSTransition)
    .map((a) => ({
      property: a.transitionProperty,
      duration: a.effect?.getTiming().duration,
      easing: a.effect?.getTiming().easing,
    }))
}

afterEach(async () => {
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})

describe("Toast", () => {
  test("a polite live region named Notifications waits before any toast", () => {
    render(<Offers manager={createToastManager()} />)
    const viewport = slot(document.body, "toast-viewport")
    expect({
      role: viewport.getAttribute("role"),
      live: viewport.getAttribute("aria-live"),
      name: viewport.getAttribute("aria-label"),
    }).toEqual({ role: "region", live: "polite", name: "Notifications" })
  })

  test("Offer removed. Undo: the action does what it says", async () => {
    let undone = 0
    render(<Offers manager={createToastManager()} onUndo={() => undone++} />)
    await userEvent.click(document.querySelector("button") as HTMLElement)
    const toast = await arrived()
    expect(slot(toast, "toast-title").textContent).toBe("Offer removed.")
    await userEvent.click(slot(toast, "toast-action"))
    expect(undone).toBe(1)
  })

  test("glass with shadow-lg, radius xl, above everything (z 60)", async () => {
    render(<Offers manager={createToastManager()} />)
    await userEvent.click(document.querySelector("button") as HTMLElement)
    const toast = await arrived()
    const style = getComputedStyle(toast)
    expect({
      blur: style.backdropFilter,
      depth: style.boxShadow.includes("0px 24px 60px -24px"),
      radius: style.borderRadius,
      layer: getComputedStyle(slot(document.body, "toast-viewport")).zIndex,
    }).toEqual({
      blur: "blur(44px) saturate(1.7)",
      depth: true,
      radius: "22.4px",
      layer: "60",
    })
  })

  test("it arrives in 450ms on --ease-out", async () => {
    render(<Offers manager={createToastManager()} />)
    await userEvent.click(document.querySelector("button") as HTMLElement)
    const toast = await shown()
    expect(transitions(toast)).toContainEqual({
      property: "transform",
      duration: 450,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    })
  })

  test("Close takes it away faster, in 200ms", async () => {
    render(<Offers manager={createToastManager()} />)
    await userEvent.click(document.querySelector("button") as HTMLElement)
    const toast = await arrived()
    await userEvent.click(slot(toast, "toast-close"))
    await frames()
    expect(transitions(toast)).toContainEqual({
      property: "transform",
      duration: 200,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    })
  })

  test("under reduced motion it only fades", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Offers manager={createToastManager()} />)
    await userEvent.click(document.querySelector("button") as HTMLElement)
    const toast = await shown()
    expect(transitions(toast).map((t) => t.property)).toEqual(["opacity"])
  })

  test.each(["light", "dark"] as const)(
    "%s: every word and icon holds 4.5:1 over the wallpaper",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      render(<Offers manager={createToastManager()} />)
      await userEvent.click(document.querySelector("button") as HTMLElement)
      const toast = await arrived()
      expect(await worstContrast(toast)).toBeGreaterThanOrEqual(4.5)
    }
  )

  test("axe passes on a toast in both themes", async () => {
    render(<Offers manager={createToastManager()} />)
    await userEvent.click(document.querySelector("button") as HTMLElement)
    await arrived()
    expect(await axeBoth(slot(document.body, "toast-viewport"))).toEqual({
      light: [],
      dark: [],
    })
  })
})
