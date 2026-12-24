import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  tabStops,
  frames,
  inTheme,
  render,
  slot,
  started,
  tokenColour,
  transitions,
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
function Settings({ handle = false }: { handle?: boolean }) {
  return (
    <div className="flex flex-col items-start gap-3 p-4">
      <Button variant="outline">Today</Button>
      <Drawer showSwipeHandle={handle}>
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

/** The open sheet, once it has arrived (its transitions finished). */
async function opened(): Promise<HTMLElement> {
  await expect
    .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
    .toBeTruthy()
  const popup = document.querySelector<HTMLElement>(
    '[data-slot="drawer-popup"]'
  ) as HTMLElement
  await frames()
  await finished(popup)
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

afterEach(async () => {
  await commands.emulateMedia({
    reducedMotion: "no-preference",
    forcedColors: "none",
  })
  await page.viewport(400, 869)
  await inTheme("light")
})

describe("Drawer, the edit sheet", () => {
  test("Tab and Shift+Tab cycle through the sheet and never leave it (A1)", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    const popup = await opened()
    expect(await tabStops(popup, 4)).toEqual({
      forward: ["Name", "Save", "Cancel", "Name"],
      backward: ["Cancel", "Save", "Name", "Cancel"],
    })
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
    await finished(popup)
    const leaving = await started(popup, () => userEvent.keyboard("{Escape}"))
    expect(
      transitions(leaving).find((t) => t.property === "transform")?.duration
    ).toBe(200)
  })

  test("under reduced motion it fades and nothing moves", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Settings />)
    const arrival = await started('[data-slot="drawer-popup"]', () =>
      userEvent.click(trigger())
    )
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeTruthy()
    const popup = slot(document.body, "drawer-popup")
    const arriving = transitions(arrival).map((t) => t.property)
    const first = popup.getBoundingClientRect()
    await finished(popup)
    const open = popup.getBoundingClientRect()
    const exit = await started(popup, () => userEvent.keyboard("{Escape}"))
    const leaving = transitions(exit).map((t) => t.property)
    const fade = exit[0]?.effect as KeyframeEffect | undefined
    const last = popup.getBoundingClientRect()
    // Whole pixels: a slide would move it by its height.
    const moved = (a: DOMRect) => [
      Math.round(a.x - open.x),
      Math.round(a.y - open.y),
    ]
    expect({
      arriving,
      leaving,
      fadesTo: fade?.getKeyframes().at(-1)?.opacity,
      movedArriving: moved(first),
      movedLeaving: moved(last),
    }).toEqual({
      arriving: ["opacity"],
      leaving: ["opacity"],
      fadesTo: "0",
      movedArriving: [0, 0],
      movedLeaving: [0, 0],
    })
  })

  test("under reduced motion a swipe still follows the finger, then it fades there", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Settings handle />)
    await userEvent.click(trigger())
    const popup = await opened()
    const open = popup.getBoundingClientRect()
    await commands.pressDown('[data-slot="drawer-swipe-handle"]')
    // Past half the sheet: a shorter drag closes it only when it is quick.
    await commands.moveMouse(0, open.height * 0.6)
    await frames()
    const dragged = popup.getBoundingClientRect()
    const exit = await started(popup, () => commands.release())
    const leaving = transitions(exit).map((t) => t.property)
    const released = popup.getBoundingClientRect()
    expect({
      followed: dragged.y - open.y > 100,
      leaving,
      stayed: Math.round(released.y - dragged.y),
    }).toEqual({ followed: true, leaving: ["opacity"], stayed: 0 })
    await closed()
  })

  // WCAG 1.4.10: 1280 x 1024 zoomed to 400%.
  test("on a very short screen a finger scrolls to its last button", async () => {
    await page.viewport(320, 256)
    render(<Settings />)
    await userEvent.click(trigger())
    const popup = await opened()
    await commands.touchDrag('[data-slot="drawer-title"]', -200)
    const cancel = slot(popup, "drawer-close")
    await expect
      .poll(
        () =>
          cancel.getBoundingClientRect().bottom <=
          popup.getBoundingClientRect().bottom
      )
      .toBe(true)
    expect(popup.isConnected).toBe(true)
  })

  test("a finger still swipes the sheet closed from its content", async () => {
    render(<Settings />)
    await userEvent.click(trigger())
    const popup = await opened()
    // Past half the sheet: a shorter drag closes it only when it is quick.
    await commands.touchDrag(
      '[data-slot="drawer-title"]',
      popup.offsetHeight * 0.6
    )
    await expect
      .poll(() => document.querySelector('[data-slot="drawer-popup"]'))
      .toBeNull()
  })

  test("under forced colours it keeps an edge (shadows are dropped)", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    render(<Settings />)
    await userEvent.click(trigger())
    const popup = await opened()
    expect(getComputedStyle(popup).outlineStyle).toBe("solid")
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
