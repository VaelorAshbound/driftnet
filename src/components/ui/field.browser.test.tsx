import { useState } from "react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  onSurface,
  states,
  SURFACES,
  type Surface,
} from "#test/browser/controls.tsx"
import {
  axeBoth,
  edgeContrast,
  failuresInStates,
  inTheme,
  render,
  slot,
  wallpaperReady,
} from "#test/browser/harness.ts"
import { CodeInput } from "./code-input"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "./field"
import { Input } from "./input"
import { NativeSelect, NativeSelectOption } from "./native-select"
import { Switch } from "./switch"
import { Textarea } from "./textarea"

// DN-13 T6: the fields foundation's screens use (screens.md: sign-in,
// settings, the edit sheet), restyled to tokens.md. Done when each state
// (empty, filled, focus, invalid) passes axe and the pixel test, disabled
// passes axe, field edges measure 3:1, and field text is 16px at every
// width. Fields sit on glass over the wallpaper, on solid glass and on the
// page.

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

function field(kind: Kind, shown: Shown = {}, surface: Surface = "glass") {
  const el = render(
    onSurface(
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

afterEach(async () => {
  await commands.emulateMedia({
    contrast: "no-preference",
    forcedColors: "none",
    colorScheme: null,
  })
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
    "%s: the edge measures 3:1, empty and invalid, by day and at night",
    async (kind) => {
      const low: string[] = []
      for (const invalid of [false, true]) {
        const { el, control } = field(kind, { invalid }, surface)
        if (surface === "glass") await wallpaperReady()
        for (const theme of ["light", "dark"] as const) {
          await inTheme(theme)
          const ratio = await edgeContrast(control, el)
          if (ratio < 3)
            low.push(`invalid=${invalid} ${theme}: ${ratio.toFixed(2)}`)
        }
        await inTheme("light")
      }
      expect(low).toEqual([])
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

  test.each([
    ["dark", "light"],
    ["light", "dark"],
  ] as const)(
    "forced colours, %s system and %s theme: edges measure 3:1, the arrow is the text colour",
    async (colorScheme, theme) => {
      await inTheme(theme)
      const { el, control, group } = field("select")
      await wallpaperReady()
      await commands.emulateMedia({ forcedColors: "active", colorScheme })
      expect(await edgeContrast(control, el)).toBeGreaterThanOrEqual(3)
      const arrow = slot(group, "native-select-icon")
      const label = slot(group, "field-label")
      expect(getComputedStyle(arrow).color).toBe(getComputedStyle(label).color)
    }
  )

  test("the code input asks for a one-time code on the number pad", () => {
    const { control } = field("code")
    expect({
      autocomplete: control.getAttribute("autocomplete"),
      inputmode: control.getAttribute("inputmode"),
      spellcheck: control.getAttribute("spellcheck"),
    }).toEqual({
      autocomplete: "one-time-code",
      inputmode: "numeric",
      spellcheck: "false",
    })
  })

  test.each([
    ["204816", "204816"],
    ["204 816", "204816"],
    ["204-816", "204816"],
    ["2048169", "204816"],
    ["Your code is 204 816.", "204816"],
  ])("the code input takes a pasted %j as %s", (pasted, kept) => {
    const seen: string[] = []
    const el = render(
      <div>
        <CodeInput
          aria-label="Code"
          onChange={(event) => seen.push(event.target.value)}
        />
      </div>
    )
    const control = el.querySelector("input")
    control?.focus()
    document.execCommand("insertText", false, pasted)
    expect([control?.value, seen]).toEqual([kept, [kept]])
  })

  test.each([
    ["a 7th digit", "9", 2, 2, "204816", 2, 0],
    ["a letter", "a", 2, 2, "204816", 2, 0],
    ["a digit over a selected one", "9", 2, 3, "209816", 3, 1],
  ])(
    "%s typed inside a full code",
    async (_, key, from, to, value, cursor, changes) => {
      let changed = 0
      const el = render(
        <div>
          <CodeInput
            aria-label="Code"
            defaultValue="204816"
            onChange={() => changed++}
          />
        </div>
      )
      const control = el.querySelector("input")
      control?.focus()
      control?.setSelectionRange(from, to)
      await userEvent.keyboard(key)
      expect([control?.value, control?.selectionStart, changed]).toEqual([
        value,
        cursor,
        changes,
      ])
    }
  )

  test.each([
    ["a whole code, cursor at the end", "135 790", 6, "135790"],
    ["a whole code, cursor inside", "135790", 2, "135790"],
    ["part of a code", "13", 2, "201348"],
  ])("pasting %s over an old code", async (_, copied, cursor, value) => {
    const el = render(
      <div>
        <input aria-label="Message" defaultValue={copied} />
        <CodeInput aria-label="Code" defaultValue="204816" />
      </div>
    )
    const [message, control] = el.querySelectorAll("input")
    message?.focus()
    message?.select()
    await userEvent.copy()
    control?.focus()
    control?.setSelectionRange(cursor, cursor)
    await userEvent.paste()
    expect(control?.value).toBe(value)
  })

  test("Enter in a full code sends the form", async () => {
    let sent = 0
    const el = render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          sent++
        }}
      >
        <CodeInput aria-label="Code" defaultValue="204816" />
      </form>
    )
    el.querySelector("input")?.focus()
    await userEvent.keyboard("{Enter}")
    expect(sent).toBe(1)
  })

  test("a controlled code input gets and shows the clean code, up to its length", async () => {
    function Form() {
      const [code, setCode] = useState("")
      return (
        <div>
          <CodeInput
            aria-label="Code"
            length={4}
            value={code}
            onChange={(event) => setCode(event.target.value)}
          />
          <output>{code}</output>
        </div>
      )
    }
    const el = render(<Form />)
    const control = el.querySelector("input")
    await userEvent.type(control ?? el, "1a 2-345")
    expect([control?.value, el.querySelector("output")?.textContent]).toEqual([
      "1234",
      "1234",
    ])
  })

  test.each(["vertical", "horizontal", "responsive"] as const)(
    "a Switch in a %s Field keeps its 52px",
    (orientation) => {
      const el = render(
        <FieldGroup>
          <Field orientation={orientation}>
            <FieldLabel htmlFor="s">Push for replies</FieldLabel>
            <Switch id="s" />
          </Field>
        </FieldGroup>
      )
      expect(el.querySelector("#s")?.getBoundingClientRect().width).toBe(52)
    }
  )
})
