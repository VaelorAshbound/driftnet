import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { CodeInput } from "./code-input"
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "./field"
import { Input } from "./input"
import { Label } from "./label"
import {
  NativeSelect,
  NativeSelectOptGroup,
  NativeSelectOption,
} from "./native-select"
import { Switch } from "./switch"
import { Textarea } from "./textarea"

// DN-13 plan: no style attribute in server HTML (the CSP blocks it). Every
// part keeps its data-slot, which the browser tests and the parts' own
// selectors read.
describe("Fields render on the server", () => {
  test("every part, no style attribute", () => {
    const html = renderToString(
      <FieldSet>
        <FieldLegend>Account</FieldLegend>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="a">Company</FieldLabel>
            <Input id="a" />
            <FieldDescription>As it appears on their site.</FieldDescription>
          </Field>
          <Field>
            <Label htmlFor="b">Note</Label>
            <Textarea id="b" />
          </Field>
          <Field>
            <FieldLabel htmlFor="c">Stage</FieldLabel>
            <NativeSelect id="c">
              <NativeSelectOptGroup label="Open">
                <NativeSelectOption value="new">New</NativeSelectOption>
              </NativeSelectOptGroup>
            </NativeSelect>
          </Field>
          <Field>
            <FieldLabel htmlFor="d">Code</FieldLabel>
            <CodeInput id="d" />
            <FieldError>That code didn't work.</FieldError>
          </Field>
          <Field orientation="horizontal">
            <Switch id="e" />
            <FieldContent>
              <FieldTitle>Push for replies</FieldTitle>
            </FieldContent>
          </Field>
        </FieldGroup>
      </FieldSet>
    )
    expect(html).not.toMatch(/\sstyle=/)
    const parts = [
      "field-set",
      "field-legend",
      "field-group",
      "field",
      "field-label",
      "input",
      "field-description",
      "label",
      "textarea",
      "native-select-wrapper",
      "native-select",
      "native-select-optgroup",
      "native-select-option",
      "native-select-icon",
      "code-input",
      "field-error",
      "switch",
      "field-content",
    ]
    expect(
      parts.filter((part) => !html.includes(`data-slot="${part}"`))
    ).toEqual([])
  })
})

describe("FieldError", () => {
  test("shows nothing without errors", () => {
    expect(renderToString(<FieldError />)).toBe("")
    expect(renderToString(<FieldError errors={[]} />)).toBe("")
  })

  test("one error, or the same error twice, is one line", () => {
    const html = renderToString(
      <FieldError
        errors={[{ message: "Enter a name." }, { message: "Enter a name." }]}
      />
    )
    expect(html).toMatch(/role="alert"[^>]*>Enter a name\.<\/div>$/)
  })

  test("different errors are a list", () => {
    const html = renderToString(
      <FieldError
        errors={[
          { message: "Enter a name." },
          undefined,
          { message: "Too long." },
        ]}
      />
    )
    expect(html).toContain("<li>Enter a name.</li><li>Too long.</li>")
  })

  test("one message among empty ones is a line", () => {
    const html = renderToString(
      <FieldError
        errors={[undefined, { message: "Too long." }, { message: "" }]}
      />
    )
    expect(html).toMatch(/role="alert"[^>]*>Too long\.<\/div>$/)
  })

  test("errors with no message show nothing", () => {
    const errors = [undefined, { message: "" }, {}]
    expect(renderToString(<FieldError errors={errors} />)).toBe("")
  })
})
