import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  frames,
  inTheme,
  render,
  slot,
  transitions,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog"
import { Button } from "./button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer"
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
  id,
}: {
  manager: ReturnType<typeof createToastManager>
  onUndo?: () => void
  id?: string
}) {
  return (
    <Toaster toastManager={manager}>
      <div className="p-4">
        <Button
          onClick={() =>
            manager.add({
              id,
              title: "Offer removed.",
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

function removeOffer() {
  return userEvent.click(page.getByRole("button", { name: "Remove offer" }))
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
  await finished(toast)
  return toast
}

async function closed() {
  await expect
    .poll(() => document.querySelector('[data-slot="toast"]'))
    .toBeNull()
}

function allToasts(): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>('[data-slot="toast"]')]
}

/** The toast at `index` in the stack (0 is the front one). */
function toastAt(index: number): HTMLElement {
  const found = allToasts().find(
    (el) =>
      getComputedStyle(el).getPropertyValue("--toast-index") === `${index}`
  )
  if (!found) throw new Error(`no toast at index ${index}`)
  return found
}

afterEach(async () => {
  await commands.safeAreaInsets({ top: 0, right: 0, bottom: 0, left: 0 })
  await commands.release()
  await commands.emulateMedia({
    reducedMotion: "no-preference",
    forcedColors: "none",
  })
  await inTheme("light")
})

describe("Toast", () => {
  test("sits 16px inside the phone's safe areas: gesture bar and sides", async () => {
    // The Xiaomi's gesture bar (docs/device-xiaomi-17-ultra.md), and side
    // insets as when it is turned.
    await commands.safeAreaInsets({ top: 0, right: 48, bottom: 20, left: 48 })
    render(<Offers manager={createToastManager()} />)
    const box = slot(document.body, "toast-viewport").getBoundingClientRect()
    expect({
      bottom: Math.round(innerHeight - box.bottom),
      left: Math.round(box.left),
      right: Math.round(innerWidth - box.right),
    }).toEqual({ bottom: 36, left: 64, right: 64 })
  })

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
    await removeOffer()
    const toast = await arrived()
    expect(slot(toast, "toast-title").textContent).toBe("Offer removed.")
    await userEvent.click(slot(toast, "toast-action"))
    expect(undone).toBe(1)
  })

  // WCAG 2.2.1: nobody has to find Undo within Base UI's 5 seconds.
  test("a toast with an action waits to be closed; one without leaves", async () => {
    const manager = createToastManager()
    render(
      <Toaster toastManager={manager} timeout={50}>
        <div />
      </Toaster>
    )
    manager.add({ title: "Offer removed.", actionProps: { children: "Undo" } })
    manager.add({ title: "Saved." })
    const titles = () =>
      [...document.querySelectorAll('[data-slot="toast-title"]')].map(
        (title) => title.textContent
      )
    await expect.poll(titles).toEqual(["Saved.", "Offer removed."])
    await expect.poll(titles).toEqual(["Offer removed."])
  })

  // WCAG 2.4.3. Base UI 1.9 gives focus back only to someone who came with
  // F6, and then keeps that place for every later toast.
  test.each([
    ["Undo", "toast-action"],
    ["Close", "toast-close"],
  ])("%s from the keyboard: focus goes back where it was", async (_, part) => {
    const manager = createToastManager()
    render(
      <Offers
        manager={manager}
        onUndo={() => manager.close("offer")}
        id="offer"
      />
    )
    const button = slot(document.body, "button")
    button.focus()
    await userEvent.keyboard("{Enter}")
    const toast = await arrived()
    await userEvent.tab()
    while (document.activeElement !== slot(toast, part)) await userEvent.tab()
    await userEvent.keyboard("{Enter}")
    await closed()
    expect(document.activeElement).toBe(button)
  })

  test("F6 goes to the toast and back, and leaves later toasts alone", async () => {
    const manager = createToastManager()
    render(
      <Toaster toastManager={manager}>
        <Button>First</Button>
        <Button>Last</Button>
      </Toaster>
    )
    const [first, last] = document.querySelectorAll<HTMLElement>("main button")
    if (!first || !last) throw new Error("no buttons drawn")
    first.focus()
    manager.add({ title: "Saved.", timeout: 0 })
    const toast = await arrived()
    await userEvent.keyboard("{F6}")
    const withF6 = document.activeElement
    await userEvent.keyboard("{Escape}")
    await closed()
    const after = document.activeElement
    last.focus()
    manager.add({ title: "Saved again.", timeout: 0 })
    const later = await arrived()
    await userEvent.tab()
    expect({
      withF6: withF6 === toast,
      after: after === first,
      later: document.activeElement === later,
    }).toEqual({ withF6: true, after: true, later: true })
  })

  // Base UI picks the next toast, but not one that isn't drawn yet or is
  // still inert (over the limit of three), and nothing after a click.
  test.each([
    ["Undo closes it, then says Restored", ["close", "add"], 1],
    ["Undo says Restored, then closes it", ["add", "close"], 1],
    ["Escape on the third of four", ["escape"], 4],
    ["a click on Close, with one more open", ["click"], 2],
  ])("focus goes back while others are open: %s", async (_, steps, count) => {
    const manager = createToastManager()
    const act = {
      close: () => manager.close("1"),
      add: () => void manager.add({ title: "Offer restored." }),
    }
    render(
      <Toaster toastManager={manager} timeout={300}>
        <Button>Remove offer</Button>
      </Toaster>
    )
    const button = slot(document.body, "button")
    button.focus()
    await userEvent.keyboard("{Shift}")
    for (let id = count; id > 0; id--) {
      manager.add({
        id: `${id}`,
        title: `Offer ${id} removed.`,
        actionProps: {
          children: "Undo",
          onClick: () => {
            if (steps.includes("close")) {
              for (const step of steps) act[step as keyof typeof act]()
            }
          },
        },
      })
    }
    await arrived()
    const target = toastAt(steps[0] === "escape" ? 2 : 0)
    if (steps[0] === "click") {
      await userEvent.click(slot(target, "toast-close"))
    } else if (steps[0] === "escape") {
      while (document.activeElement !== target) await userEvent.tab()
      await userEvent.keyboard("{Escape}")
    } else {
      const undo = slot(target, "toast-action")
      while (document.activeElement !== undo) await userEvent.tab()
      await userEvent.keyboard("{Enter}")
    }
    await expect.poll(() => target.isConnected).toBe(false)
    expect(document.activeElement).toBe(button)
    // "Restored" has no action: nothing keeps it (focus would pause it, and
    // so would the mouse, left there by the test before).
    await userEvent.hover(button)
    if (count === 1) await closed()
  })

  test("F6 while a toast leaves: later toasts are left alone too", async () => {
    const manager = createToastManager()
    render(
      <Toaster toastManager={manager}>
        <Button>First</Button>
        <Button>Last</Button>
      </Toaster>
    )
    const [first, last] = document.querySelectorAll<HTMLElement>("main button")
    if (!first || !last) throw new Error("no buttons drawn")
    first.focus()
    const id = manager.add({ title: "Saved.", timeout: 0 })
    await arrived()
    manager.close(id)
    await frames()
    await userEvent.keyboard("{F6}")
    await closed()
    last.focus()
    manager.add({ title: "Saved again.", timeout: 0 })
    const later = await arrived()
    await userEvent.tab()
    expect(document.activeElement).toBe(later)
  })

  test("F6 passes over a toast that is leaving", async () => {
    const manager = createToastManager()
    render(
      <Toaster toastManager={manager}>
        <Button>First</Button>
      </Toaster>
    )
    manager.add({ title: "Saved.", timeout: 0 })
    const id = manager.add({ title: "Saved again.", timeout: 0 })
    await arrived()
    const staying = toastAt(1)
    manager.close(id)
    await frames()
    await userEvent.keyboard("{F6}")
    expect(document.activeElement).toBe(staying)
  })

  test("the control it came from is gone: focus goes to the page", async () => {
    const manager = createToastManager()
    render(<Offers manager={manager} />)
    const button = slot(document.body, "button")
    button.focus()
    await userEvent.keyboard("{Enter}")
    const toast = await arrived()
    await userEvent.tab()
    expect(document.activeElement).toBe(toast)
    button.hidden = true
    await userEvent.keyboard("{Escape}")
    await closed()
    expect(document.activeElement).toBe(document.querySelector("main"))
  })

  // WCAG 2.4.11: the button just pressed at the page's end stays in view.
  test("a toast never covers the control that has focus", async () => {
    await commands.safeAreaInsets({ top: 0, right: 0, bottom: 20, left: 0 })
    render(
      <div className="flex flex-col pb-(--toast-room)">
        <div className="h-[1200px]" />
        <Offers manager={createToastManager()} />
      </div>
    )
    const button = slot(document.body, "button")
    // At the bottom edge, where Tab would leave it without the room.
    button.scrollIntoView({ block: "end" })
    window.scrollBy(0, button.getBoundingClientRect().bottom - innerHeight)
    button.focus({ preventScroll: true })
    await userEvent.keyboard("{Enter}")
    const toast = await arrived()
    expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      toast.getBoundingClientRect().top
    )
  })

  test.each([
    [
      "a title that wraps",
      1,
      "Offer for Example Studio Ltd in Larkhaven removed from today's list.",
    ],
    ["three at once", 3, "Offer removed."],
  ])("nor do taller ones: %s", async (_, count, title) => {
    await commands.safeAreaInsets({ top: 0, right: 0, bottom: 20, left: 0 })
    const manager = createToastManager()
    render(
      <Toaster toastManager={manager}>
        <div className="flex flex-col items-start pb-(--toast-room)">
          <div className="h-[1200px]" />
          <Button>Remove offer</Button>
        </div>
      </Toaster>
    )
    const button = slot(document.body, "button")
    // At the bottom edge, where Tab would leave it without the room.
    window.scrollBy(0, button.getBoundingClientRect().bottom - innerHeight)
    button.focus({ preventScroll: true })
    await userEvent.keyboard("{Shift}")
    for (let n = 0; n < count; n++) {
      manager.add({ title, actionProps: { children: "Undo" } })
    }
    await arrived()
    await Promise.all(allToasts().map(finished))
    const top = Math.min(
      ...allToasts().map((toast) => toast.getBoundingClientRect().top)
    )
    expect(button.getBoundingClientRect().bottom).toBeLessThanOrEqual(top)
  })

  // A waiting toast would cover the sheet's last buttons (T9 review).
  describe("over a sheet or a dialog it moves to the top", () => {
    const manager = createToastManager()
    const undo = { children: "Undo" }
    const remove = () =>
      void manager.add({ title: "Offer removed.", actionProps: undo })

    afterEach(() => manager.close())

    function Edit({ onSave }: { onSave?: () => void }) {
      return (
        <Toaster toastManager={manager}>
          <Drawer>
            <DrawerTrigger>Edit offer</DrawerTrigger>
            <DrawerContent>
              <DrawerTitle>Edit offer</DrawerTitle>
              <DrawerClose onClick={onSave}>Save</DrawerClose>
            </DrawerContent>
          </Drawer>
          <AlertDialog>
            <AlertDialogTrigger>Remove passkey</AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
            </AlertDialogContent>
          </AlertDialog>
        </Toaster>
      )
    }

    const press = (name: string) =>
      userEvent.click(page.getByRole("button", { name }))

    /** Where the front toast rests: px from the top and from the bottom. */
    async function rests() {
      await frames()
      const toast = toastAt(0)
      await finished(toast)
      const { top, bottom } = toast.getBoundingClientRect()
      return [Math.round(top), Math.round(innerHeight - bottom)]
    }

    test.each([
      ["sheet", "Edit offer", "Save"],
      ["dialog", "Remove passkey", "Cancel"],
    ])("while the %s is open, and back after", async (_, open, close) => {
      await commands.safeAreaInsets({ top: 40, right: 0, bottom: 20, left: 0 })
      render(<Edit />)
      remove()
      await arrived()
      const before = await rests()
      await press(open)
      const during = await rests()
      await press(close)
      const after = await rests()
      expect([before[1], during[0], after[1]]).toEqual([36, 56, 36])
    })

    test("closing it leaves the sheet open", async () => {
      render(<Edit />)
      remove()
      await arrived()
      await press("Edit offer")
      const toast = toastAt(0)
      await userEvent.click(slot(toast, "toast-close"))
      await expect.poll(() => toast.isConnected).toBe(false)
      await frames()
      expect(slot(document.body, "drawer-popup").dataset["open"]).toBe("")
    })

    test("saved as the sheet closes: it arrives below and stays there", async () => {
      render(<Edit onSave={() => void manager.add({ title: "Saved." })} />)
      await press("Edit offer")
      await press("Save")
      const viewport = slot(document.body, "toast-viewport")
      await shown()
      expect(viewport.getBoundingClientRect().top).toBeGreaterThan(400)
    })

    test("those behind show below it, and a swipe up closes it", async () => {
      render(<Edit />)
      remove()
      remove()
      await arrived()
      await press("Edit offer")
      // Off the toasts: under the mouse the stack spreads out.
      await userEvent.hover(page.getByRole("button", { name: "Save" }))
      const [top = 0] = await rests()
      const front = toastAt(0)
      const behind = toastAt(1)
      await finished(behind)
      expect([
        Math.round(behind.getBoundingClientRect().bottom),
        front.getBoundingClientRect().height,
      ]).toEqual([top + 76 + 12, 76])
      await commands.pressDown(
        '[data-slot="toast-content"]:not([data-behind]) [data-slot="toast-title"]'
      )
      await commands.moveMouse(0, -60)
      await commands.release()
      await expect.poll(() => front.isConnected).toBe(false)
      expect(behind.isConnected).toBe(true)
    })
  })

  test("glass with shadow-lg, radius xl, above everything (z 60)", async () => {
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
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
    await removeOffer()
    const toast = await shown()
    expect(transitions(toast)).toContainEqual({
      property: "transform",
      duration: 450,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    })
  })

  test("Close takes it away faster, in 200ms", async () => {
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
    const toast = await arrived()
    await userEvent.click(slot(toast, "toast-close"))
    await frames()
    expect(transitions(toast)).toContainEqual({
      property: "transform",
      duration: 200,
      easing: "cubic-bezier(0.23, 1, 0.32, 1)",
    })
  })

  test("under reduced motion it arrives with a fade, in its place", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
    const toast = await shown()
    const arriving = transitions(toast).map((t) => t.property)
    const first = toast.getBoundingClientRect()
    await finished(toast)
    const settled = toast.getBoundingClientRect()
    expect({
      arriving,
      moved: Math.round(first.y - settled.y),
    }).toEqual({ arriving: ["opacity"], moved: 0 })
  })

  test("under reduced motion a toast behind leaves where it is", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
    await arrived()
    await removeOffer()
    await frames()
    await finished(toastAt(0))
    // Hovering the stack spreads it out: each toast in its own place.
    await userEvent.hover(toastAt(0))
    await frames()
    const behind = toastAt(1)
    await finished(behind)
    const before = behind.getBoundingClientRect()
    await userEvent.click(slot(behind, "toast-close"))
    await frames()
    const after = behind.getBoundingClientRect()
    expect({
      leaving: transitions(behind).map((t) => t.property),
      moved: Math.round(after.y - before.y),
    }).toEqual({ leaving: ["opacity"], moved: 0 })
  })

  test("under reduced motion a swipe follows the finger, then it fades there", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
    const toast = await arrived()
    const start = toast.getBoundingClientRect()
    await commands.pressDown('[data-slot="toast-title"]')
    await commands.moveMouse(0, 60)
    await frames()
    const dragged = toast.getBoundingClientRect()
    await commands.release()
    await frames()
    const released = toast.getBoundingClientRect()
    expect({
      followed: dragged.y - start.y > 30,
      leaving: transitions(toast).map((t) => t.property),
      stayed: Math.round(released.y - dragged.y),
    }).toEqual({ followed: true, leaving: ["opacity"], stayed: 0 })
  })

  test("under forced colours it keeps an edge (shadows are dropped)", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
    const toast = await arrived()
    expect(getComputedStyle(toast).outlineStyle).toBe("solid")
  })

  test("Tab reaches the toast and shows our focus outline", async () => {
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
    const toast = await arrived()
    await userEvent.tab()
    const style = getComputedStyle(toast)
    expect({
      focused: document.activeElement === toast,
      outline: [style.outlineStyle, style.outlineWidth, style.outlineOffset],
    }).toEqual({ focused: true, outline: ["solid", "2px", "2px"] })
  })

  test.each(["light", "dark"] as const)(
    "%s: every word and icon holds 4.5:1 over the wallpaper",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      render(<Offers manager={createToastManager()} />)
      await removeOffer()
      const toast = await arrived()
      expect(await worstContrast(toast)).toBeGreaterThanOrEqual(4.5)
    }
  )

  // The brightest thing a page puts under it at night (WCAG 1.4.3).
  test.each(["light", "dark"] as const)(
    "%s: every word and icon holds 4.5:1 over a primary button",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      render(
        <div>
          <Offers manager={createToastManager()} />
          <div className="fixed inset-x-0 bottom-0 h-40 bg-primary" />
        </div>
      )
      await removeOffer()
      const toast = await arrived()
      expect(await worstContrast(toast)).toBeGreaterThanOrEqual(4.5)
    }
  )

  test("axe passes on a toast in both themes", async () => {
    render(<Offers manager={createToastManager()} />)
    await removeOffer()
    await arrived()
    expect(await axeBoth(slot(document.body, "toast-viewport"))).toEqual({
      light: [],
      dark: [],
    })
  })
})
