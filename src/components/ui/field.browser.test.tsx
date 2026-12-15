import type { ReactNode } from "react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  edgeContrast,
  failuresInStates,
  inTheme,
  render,
  wallpaperReady,
  type State,
} from "#test/browser/harness.ts"
import { CodeInput } from "./code-input"
import { Field, FieldDescription, FieldError, FieldLabel } from "./field"
import { Input } from "./input"
import { NativeSelect, NativeSelectOption } from "./native-select"
import { Textarea } from "./textarea"

// DN-13 T6: the fields foundation's screens use (screens.md: sign-in,
// settings, the edit sheet), restyled to tokens.md. Done when each state
// (empty, filled, focus, invalid) passes axe and the pixel test, disabled
// passes axe, field edges measure 3:1, and field text is 16px at every
// width. Fields sit on glass over the wallpaper, on solid glass and on the
// page.
const SURFACES = ["glass", "bg-glass-solid", "bg-background"] as const
type Surface = (typeof SURFACES)[number]

type Shown = { filled?: boolean; invalid?: boolean; disabled?: boolean }

const CONTROLS = {
  input: ({ filled, invalid, disabled }: Shown) => (
    <Input
      id="f"
      placeholder="Example Studio Ltd"
      defaultValue={filled ? "Larkhaven Bakery" : undefined}
      aria-invalid={invalid || undefined}
      disabled={disabled}
    />
  ),
  textarea: ({ filled, invalid, disabled }: Shown) => (
    <Textarea
      id="f"
      placeholder="A note for the draft"
      defaultValue={filled ? "Mention the slow booking page." : undefined}
      aria-invalid={invalid || undefined}
      disabled={disabled}
    />
  ),
  select: ({ filled, invalid, disabled }: Shown) => (
    <NativeSelect
      id="f"
      defaultValue={filled ? "replied" : ""}
      aria-invalid={invalid || undefined}
      disabled={disabled}
    >
      <NativeSelectOption value="">Choose a stage</NativeSelectOption>
      <NativeSelectOption value="new">New</NativeSelectOption>
      <NativeSelectOption value="replied">Replied</NativeSelectOption>
    </NativeSelect>
  ),
  code: ({ filled, invalid, disabled }: Shown) => (
    <CodeInput
      id="f"
      defaultValue={filled ? "204816" : undefined}
      aria-invalid={invalid || undefined}
      disabled={disabled}
    />
  ),
} as const
type Kind = keyof typeof CONTROLS
const KINDS = Object.keys(CONTROLS) as Kind[]

/** The surface a field sits on; glass is a card over the wallpaper. */
function on(surface: Surface, child: ReactNode) {
  return surface === "glass" ? (
    <div className="p-4">
      <div className="glass rounded-xl p-4">{child}</div>
    </div>
  ) : (
    <div className={`p-4 ${surface}`}>{child}</div>
  )
}

function field(kind: Kind, shown: Shown = {}, surface: Surface = "glass") {
  const el = render(
    on(
      surface,
      <Field data-invalid={shown.invalid || undefined}>
        <FieldLabel htmlFor="f">Company</FieldLabel>
        {CONTROLS[kind](shown)}
        <FieldDescription>As it appears on their site.</FieldDescription>
        {shown.invalid && <FieldError>Enter the company's name.</FieldError>}
      </Field>
    )
  )
  const control = el.querySelector<HTMLElement>("#f")
  if (!control) throw new Error(`no ${kind} drawn`)
  const group = el.querySelector<HTMLElement>("[data-slot=field]")
  if (!group) throw new Error("no field drawn")
  return { el, control, group }
}

function states(): State[] {
  return [
    { name: "rest" },
    {
      name: "focus",
      enter: async () => {
        ;(document.activeElement as HTMLElement | null)?.blur()
        await userEvent.tab()
      },
      leave: () => (document.activeElement as HTMLElement | null)?.blur(),
    },
  ]
}

afterEach(async () => {
  await commands.emulateMedia({ contrast: "no-preference" })
  await page.viewport(400, 869)
  await inTheme("light")
})

describe.each(SURFACES)("Fields on %s", (surface) => {
  test.each(KINDS)(
    "%s: empty, filled and invalid read at 4.5:1 and pass axe, at rest and focused",
    async (kind) => {
      for (const shown of [{}, { filled: true }, { invalid: true }]) {
        const { el, group } = field(kind, shown, surface)
        if (surface === "glass") await wallpaperReady()
        const failures = await failuresInStates(el, group, states())
        expect({ shown, failures }).toEqual({ shown, failures: [] })
      }
    }
  )

  test.each(KINDS)(
    "%s: the edge measures 3:1, by day and at night",
    async (kind) => {
      const { el, control } = field(kind, {}, surface)
      if (surface === "glass") await wallpaperReady()
      const measured: Record<string, number> = {}
      for (const theme of ["light", "dark"] as const) {
        await inTheme(theme)
        measured[theme] = await edgeContrast(control, el)
      }
      expect(measured.light).toBeGreaterThanOrEqual(3)
      expect(measured.dark).toBeGreaterThanOrEqual(3)
    }
  )
})

describe("Fields' shape and states (tokens.md)", () => {
  test.each(KINDS)("%s: disabled passes axe, at half opacity", async (kind) => {
    const { el, control } = field(kind, { disabled: true })
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
    expect(getComputedStyle(control).opacity).toBe("0.5")
  })

  test.each([400, 1280])(
    "field text is 16px or more at %ipx wide",
    async (width) => {
      await page.viewport(width, 869)
      const sizes = KINDS.map((kind) => {
        const { control } = field(kind, { filled: true })
        return [kind, parseFloat(getComputedStyle(control).fontSize) >= 16]
      })
      expect(Object.fromEntries(sizes)).toEqual({
        input: true,
        textarea: true,
        select: true,
        code: true,
      })
    }
  )

  test("input, select and code are 48px tall, textarea at least 96px; all round 16px", () => {
    const shapes = KINDS.map((kind) => {
      const { control } = field(kind)
      const style = getComputedStyle(control)
      return [
        kind,
        [control.getBoundingClientRect().height, style.borderTopLeftRadius],
      ]
    })
    expect(Object.fromEntries(shapes)).toEqual({
      input: [48, "16px"],
      textarea: [96, "16px"],
      select: [48, "16px"],
      code: [48, "16px"],
    })
  })

  test("the fill is --field, not see-through or nova's bg-input", async () => {
    const { control } = field("input")
    const fills: string[] = []
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      fills.push(getComputedStyle(control).backgroundColor)
    }
    expect(fills).toEqual([
      "rgba(255, 255, 255, 0.66)",
      "rgba(255, 255, 255, 0.07)",
    ])
  })

  test("focus: a 2px outline in --ring over a 2px --ring-offset band", async () => {
    const { control } = field("input")
    await userEvent.tab()
    const style = getComputedStyle(control)
    expect({
      focused: document.activeElement === control,
      outline: [style.outlineStyle, style.outlineWidth, style.outlineOffset],
      color: style.outlineColor,
      band: style.boxShadow.includes("rgb(255, 255, 255) 0px 0px 0px 2px"),
    }).toEqual({
      focused: true,
      outline: ["solid", "2px", "2px"],
      color: "rgb(100, 69, 156)",
      band: true,
    })
  })

  test("invalid: a red edge and ring at rest, the solid band when focused", async () => {
    const { control } = field("input", { invalid: true })
    const rest = getComputedStyle(control)
    const atRest = [
      rest.borderTopColor,
      rest.boxShadow.includes("0px 0px 0px 3px"),
    ]
    await userEvent.tab()
    const focused = getComputedStyle(control).boxShadow
    // --destructive by day is #98201a.
    expect({
      atRest,
      band: focused.includes("rgb(255, 255, 255) 0px 0px 0px 2px"),
      ring: focused.includes("0px 0px 0px 3px"),
    }).toEqual({ atRest: ["rgb(152, 32, 26)", true], band: true, ring: false })
  })

  test("the error is announced as it appears", () => {
    const { group } = field("input", { invalid: true })
    const error = group.querySelector("[data-slot=field-error]")
    expect(error?.getAttribute("role")).toBe("alert")
  })

  test("more contrast: the edge is 2px foreground", async () => {
    await commands.emulateMedia({ contrast: "more" })
    const { control } = field("input")
    const style = getComputedStyle(control)
    expect([style.borderTopWidth, style.borderTopColor]).toEqual([
      "2px",
      "rgb(17, 18, 22)",
    ])
  })

  test("the code input asks for a one-time code on the number pad", () => {
    const { control } = field("code")
    expect({
      autocomplete: control.getAttribute("autocomplete"),
      inputmode: control.getAttribute("inputmode"),
      pattern: control.getAttribute("pattern"),
      maxlength: control.getAttribute("maxlength"),
      spellcheck: control.getAttribute("spellcheck"),
    }).toEqual({
      autocomplete: "one-time-code",
      inputmode: "numeric",
      pattern: "[0-9]*",
      maxlength: "6",
      spellcheck: "false",
    })
  })
})
