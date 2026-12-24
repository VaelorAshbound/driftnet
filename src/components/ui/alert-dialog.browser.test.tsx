import { KeyIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  frames,
  inTheme,
  render,
  slot,
  started,
  tabStops,
  tokenColour,
  transitions,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog"
import { Button } from "./button"

// DN-13 T8: confirmations (screens.md: remove a passkey, sign out all
// others, new codes). An alert dialog asks for an answer: focus starts on
// Cancel (the safe one), Tab stays inside, Escape cancels and focus goes
// back to the button that asked; a tap outside does nothing. tokens.md:
// glass with shadow-lg, radius xl, over the --scrim; it arrives in 200ms
// (opacity and a 0.95 scale, --ease-out) and closes in 150ms; under
// reduced motion it only fades.
function Passkeys({
  consequence = "The laptop it lives on can't sign in with it any more.",
}: {
  consequence?: string
}) {
  return (
    <div className="flex flex-col items-start gap-3 p-4">
      <Button variant="outline">Add passkey</Button>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="destructive" />}>
          Remove passkey
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogMedia>
              <KeyIcon />
            </AlertDialogMedia>
            <AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
            <AlertDialogDescription>{consequence}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction variant="destructive">Remove</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Button variant="outline">Sessions</Button>
    </div>
  )
}

const POPUP = '[data-slot="alert-dialog-content"]'

async function shown(): Promise<HTMLElement> {
  await expect.poll(() => document.querySelector(POPUP)).toBeTruthy()
  await frames()
  return document.querySelector(POPUP) as HTMLElement
}

async function open(): Promise<void> {
  await userEvent.click(trigger())
  await shown()
}

async function opened(): Promise<HTMLElement> {
  const popup = await shown()
  await finished(popup)
  return popup
}

function trigger() {
  return slot(document.body, "alert-dialog-trigger")
}

afterEach(async () => {
  await commands.emulateMedia({
    reducedMotion: "no-preference",
    forcedColors: "none",
  })
  await page.viewport(400, 869)
  await inTheme("light")
})

describe("AlertDialog, a confirmation", () => {
  test("an alert dialog named by its question and described by its consequence", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    await opened()
    const dialog = page.getByRole("alertdialog", {
      name: "Remove this passkey?",
    })
    expect(dialog.element().getAttribute("aria-describedby")).toBe(
      slot(document.body, "alert-dialog-description").id
    )
  })

  test("focus starts on Cancel and Tab cycles its two answers (A1)", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await opened()
    expect(document.activeElement?.textContent).toBe("Cancel")
    expect(await tabStops(popup, 3)).toEqual({
      forward: ["Remove", "Cancel", "Remove"],
      backward: ["Cancel", "Remove", "Cancel"],
    })
  })

  test("Escape cancels and focus goes back to Remove passkey", async () => {
    render(<Passkeys />)
    trigger().focus()
    await userEvent.keyboard("{Enter}")
    await opened()
    await userEvent.keyboard("{Escape}")
    await expect.poll(() => document.querySelector(POPUP)).toBeNull()
    expect(document.activeElement).toBe(trigger())
  })

  test("a tap outside does nothing: it waits for an answer", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await opened()
    await userEvent.click(slot(document.body, "alert-dialog-overlay"), {
      position: { x: 20, y: 20 },
      force: true,
    })
    // Long enough for a close to finish (150ms) had it started.
    await frames()
    await finished(popup)
    await frames()
    expect(document.querySelector(POPUP)?.hasAttribute("data-open")).toBe(true)
  })

  test("glass with shadow-lg, radius xl, over the --scrim", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await opened()
    const style = getComputedStyle(popup)
    expect({
      blur: style.backdropFilter,
      depth: style.boxShadow.includes("0px 24px 60px -24px"),
      radius: style.borderRadius,
      scrim: getComputedStyle(slot(document.body, "alert-dialog-overlay"))
        .backgroundColor,
    }).toEqual({
      blur: "blur(44px) saturate(1.7)",
      depth: true,
      radius: "22.4px",
      scrim: tokenColour("bg-scrim", "backgroundColor"),
    })
  })

  test("its icon is --brand on a tint mixed into solid glass (owner, T9)", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    const tile = slot(await opened(), "alert-dialog-media")
    expect({
      icon: getComputedStyle(tile.querySelector("svg") as SVGElement).color,
      tile: getComputedStyle(tile).backgroundColor,
    }).toEqual({
      icon: tokenColour("text-brand", "color"),
      tile: tokenColour(
        "bg-[color-mix(in_oklab,var(--brand)_16%,var(--glass-solid))]",
        "backgroundColor"
      ),
    })
  })

  test("it arrives in 200ms on --ease-out and closes in 150ms", async () => {
    render(<Passkeys />)
    const arriving = transitions(await started(POPUP, open))
    const popup = await shown()
    await finished(popup)
    const leaving = transitions(
      await started(popup, () => userEvent.keyboard("{Escape}"))
    )
    expect({ arriving, leaving }).toEqual({
      arriving: [
        {
          property: "opacity",
          duration: 200,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        },
        {
          property: "scale",
          duration: 200,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        },
      ],
      leaving: [
        {
          property: "opacity",
          duration: 150,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        },
        {
          property: "scale",
          duration: 150,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
        },
      ],
    })
  })

  test("under reduced motion it only fades: no scale either way", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Passkeys />)
    const arrival = await started(POPUP, open)
    const popup = await shown()
    const arriving = transitions(arrival).map((t) => t.property)
    const scaleArriving = getComputedStyle(popup).scale
    await finished(popup)
    const exit = await started(popup, () => userEvent.keyboard("{Escape}"))
    const leaving = transitions(exit).map((t) => t.property)
    const fade = exit[0]?.effect as KeyframeEffect | undefined
    expect({
      arriving,
      leaving,
      scaleArriving,
      scaleLeaving: getComputedStyle(popup).scale,
      fadesTo: fade?.getKeyframes().at(-1)?.opacity,
    }).toEqual({
      arriving: ["opacity"],
      leaving: ["opacity"],
      scaleArriving: "1",
      scaleLeaving: "1",
      fadesTo: "0",
    })
  })

  test("under forced colours it keeps an edge (shadows are dropped)", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await opened()
    expect(getComputedStyle(popup).outlineStyle).toBe("solid")
  })

  test("a long consequence on a phone held sideways scrolls inside the screen", async () => {
    await page.viewport(800, 360)
    render(
      <Passkeys consequence={"Every session it started ends. ".repeat(30)} />
    )
    await userEvent.click(trigger())
    const popup = await opened()
    const box = popup.getBoundingClientRect()
    expect({
      top: box.top >= 0,
      bottom: box.bottom <= window.innerHeight,
      scrolls: popup.scrollHeight > popup.clientHeight,
    }).toEqual({ top: true, bottom: true, scrolls: true })
  })

  test.each(["light", "dark"] as const)(
    "%s: every word and icon holds 4.5:1 over the wallpaper",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      render(<Passkeys />)
      await userEvent.click(trigger())
      const popup = await opened()
      expect(await worstContrast(popup)).toBeGreaterThanOrEqual(4.5)
    }
  )

  test("axe passes on the open dialog in both themes", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await opened()
    expect(await axeBoth(popup)).toEqual({ light: [], dark: [] })
  })
})
