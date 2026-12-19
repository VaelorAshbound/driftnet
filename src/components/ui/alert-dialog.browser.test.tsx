import { KeyIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  tokenColour,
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
function Passkeys() {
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
            <AlertDialogDescription>
              The laptop it lives on can't sign in with it any more.
            </AlertDialogDescription>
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

function frames(n = 2) {
  return new Promise<void>((resolve) => {
    const step = (left: number) =>
      left === 0 ? resolve() : requestAnimationFrame(() => step(left - 1))
    step(n)
  })
}

const POPUP = '[data-slot="alert-dialog-content"]'

async function shown(): Promise<HTMLElement> {
  await expect.poll(() => document.querySelector(POPUP)).toBeTruthy()
  await frames()
  return document.querySelector(POPUP) as HTMLElement
}

async function opened(): Promise<HTMLElement> {
  const popup = await shown()
  await Promise.all(popup.getAnimations().map((a) => a.finished))
  return popup
}

function trigger() {
  return slot(document.body, "alert-dialog-trigger")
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

  test("focus starts on Cancel and Tab never leaves it", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await opened()
    expect(document.activeElement?.textContent).toBe("Cancel")
    const left: string[] = []
    for (let i = 0; i < 6; i++) {
      await userEvent.tab()
      if (!popup.contains(document.activeElement))
        left.push(`Tab ${i + 1}: ${document.activeElement?.textContent}`)
    }
    for (let i = 0; i < 6; i++) {
      await userEvent.tab({ shift: true })
      if (!popup.contains(document.activeElement))
        left.push(`Shift+Tab ${i + 1}: ${document.activeElement?.textContent}`)
    }
    expect(left).toEqual([])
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
    await opened()
    await userEvent.click(slot(document.body, "alert-dialog-overlay"), {
      position: { x: 20, y: 20 },
      force: true,
    })
    // Long enough for a close to finish (150ms) had it started.
    await frames()
    const popup = document.querySelector<HTMLElement>(POPUP)
    await Promise.all(popup?.getAnimations().map((a) => a.finished) ?? [])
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

  test("it arrives in 200ms on --ease-out and closes in 150ms", async () => {
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await shown()
    const arriving = transitions(popup)
    await Promise.all(popup.getAnimations().map((a) => a.finished))
    await userEvent.keyboard("{Escape}")
    await frames()
    const leaving = transitions(popup)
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

  test("under reduced motion it only fades", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    render(<Passkeys />)
    await userEvent.click(trigger())
    const popup = await shown()
    expect(transitions(popup).map((t) => t.property)).toEqual(["opacity"])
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
