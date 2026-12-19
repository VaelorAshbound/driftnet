import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  tokenColour,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { Button } from "./button"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer"
import { Field, FieldLabel } from "./field"
import { Input } from "./input"

// DN-13 T8: the edit sheet (screens.md, Settings: Edit opens the sheet on
// the phone). tokens.md: glass with shadow-lg, radius 2xl, floating 8px in
// from the edges, over the --scrim; it arrives in 450ms on the drawer
// curve and closes faster (200ms); under reduced motion it fades and
// nothing moves. Audit finding A1 (DN-11): focus left the open sheet for
// the page behind it; here Tab never leaves it, and Escape and the scrim
// close it and hand focus back to the button that opened it.
function Settings() {
  return (
    <div className="flex flex-col items-start gap-3 p-4">
      <Button variant="outline">Today</Button>
      <Drawer>
        <DrawerTrigger render={<Button />}>Edit offer</DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Edit offer</DrawerTitle>
            <DrawerDescription>
              The name and the price range drafts may quote.
            </DrawerDescription>
          </DrawerHeader>
          <div className="px-4 py-3">
            <Field>
              <FieldLabel htmlFor="offer-name">Name</FieldLabel>
              <Input id="offer-name" defaultValue="Site speed audit" />
            </Field>
          </div>
          <DrawerFooter>
            <Button>Save</Button>
            <DrawerClose render={<Button variant="outline" />}>
              Cancel
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
      <Button variant="outline">Settings</Button>
    </div>
  )
}

function frames(n = 2) {
  return new Promise<void>((resolve) => {
    const step = (left: number) =>
      left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
    step(n)
  })
}

/** The open sheet, once it has arrived (its transitions finished). */
async function opened(): Promise<HTMLElement> {
  await expect
    .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
    .toBeTruthy()
  const popup = document.querySelector<HTMLElement>(
    '[data-slot="drawer-popup"]'
  ) as HTMLElement
  await frames()
  await Promise.all(popup.getAnimations().map((a) => a.finished))
  return popup
}

async function closed() {
  await expect
    .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
    .toBeNull()
}

function trigger() {
  return document.querySelector<HTMLElement>(
    '[data-slot="drawer-trigger"]'
  ) as HTMLElement
}

/** The transitions running on `el`: property and duration. */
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

describe("Drawer, the edit sheet", () => {
  test("Tab and Shift+Tab never leave the open sheet (A1)", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    const popup = await opened()
    const left: string[] = []
    for (let i = 0; i < 8; i++) {
      await userEvent.tab()
      if (!popup.contains(document.activeElement))
        left.push(`Tab ${i + 1}: ${document.activeElement?.textContent}`)
    }
    for (let i = 0; i < 8; i++) {
      await userEvent.tab({ shift: true })
      if (!popup.contains(document.activeElement))
        left.push(`Shift+Tab ${i + 1}: ${document.activeElement?.textContent}`)
    }
    expect(left).toEqual([])
  })

  test("Escape closes it and focus goes back to Edit offer", async () => {
    render(<Settings />)
    trigger().focus()
    await userEvent.keyboard("{Enter}")
    await opened()
    await userEvent.keyboard("{Escape}")
    await closed()
    expect(document.activeElement).toBe(trigger())
  })

  test("a tap on the dimmed page closes it and focus goes back to Edit offer", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    await opened()
    // The tap lands on the full-screen viewport above the scrim, as a
    // finger's does.
    await userEvent.click(slot(document.body, "drawer-viewport"), {
      position: { x: 20, y: 20 },
    })
    await closed()
    expect(document.activeElement).toBe(trigger())
  })

  test("glass with shadow-lg, radius 2xl, 8px in from the edges", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    const popup = await opened()
    const style = getComputedStyle(popup)
    const box = popup.getBoundingClientRect()
    expect({
      blur: style.backdropFilter,
      depth: style.boxShadow.includes("0px 24px 60px -24px"),
      radius: style.borderRadius,
      left: box.left,
      right: window.innerWidth - box.right,
      bottom: window.innerHeight - box.bottom,
    }).toEqual({
      blur: "blur(44px) saturate(1.7)",
      depth: true,
      radius: "28.8px",
      left: 8,
      right: 8,
      bottom: 8,
    })
  })

  test("the scrim is --scrim", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    await opened()
    const scrim = document.querySelector<HTMLElement>(
      '[data-slot="drawer-overlay"]'
    ) as HTMLElement
    expect(getComputedStyle(scrim).backgroundColor).toBe(
      tokenColour("bg-scrim", "backgroundColor")
    )
  })

  test("it arrives in 450ms on the drawer curve and closes in 200ms", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeTruthy()
    const popup = slot(document.body, "drawer-popup")
    await frames()
    expect(transitions(popup)).toContainEqual({
      property: "transform",
      duration: 450,
      easing: "cubic-bezier(0.32, 0.72, 0, 1)",
    })
    await Promise.all(popup.getAnimations().map((a) => a.finished))
    await userEvent.keyboard("{Escape}")
    await frames()
    expect(
      transitions(popup).find((t) => t.property === "transform")?.duration
    ).toBe(200)
  })

  test("under reduced motion it fades and nothing moves", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Settings />)
    await userEvent.click(trigger())
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeTruthy()
    const popup = slot(document.body, "drawer-popup")
    await frames()
    const arriving = transitions(popup).map((t) => t.property)
    await Promise.all(popup.getAnimations().map((a) => a.finished))
    await userEvent.keyboard("{Escape}")
    await frames()
    const leaving = transitions(popup).map((t) => t.property)
    expect({ arriving, leaving }).toEqual({
      arriving: ["opacity"],
      leaving: ["opacity"],
    })
  })

  test.each(["light", "dark"] as const)(
    "%s: every word on the sheet holds 4.5:1 over the wallpaper",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      render(<Settings />)
      await userEvent.click(trigger())
      const popup = await opened()
      expect(await worstContrast(popup)).toBeGreaterThanOrEqual(4.5)
    }
  )

  test("axe passes on the open sheet in both themes", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    const popup = await opened()
    expect(await axeBoth(popup)).toEqual({ light: [], dark: [] })
  })
})
