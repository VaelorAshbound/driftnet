// One field of a section's form, whatever it asks for (DN-22).
import { useField } from "@tanstack/react-form"
import { type ComponentProps, useState } from "react"
import { Button } from "#/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import { Switch } from "#/components/ui/switch"
import { Textarea } from "#/components/ui/textarea"
import { idOf, type SectionPage } from "./section-page"
import type { FieldSpec } from "./sections"

type Name =
  | `fields.${string}`
  | `offers[${number}].${"name" | "from" | "to" | "fromDays" | "toDays"}`

type Props = {
  page: SectionPage
  name: Name
  spec: Pick<FieldSpec, "label" | "autoComplete" | "hint"> & {
    type?: FieldSpec["type"] | "days"
  }
  /** Nobody has to fill it in. */
  isOptional?: boolean
}

export function SettingsField({ page, name, spec, isOptional = false }: Props) {
  const { type, label, hint, autoComplete = "off" } = spec
  const field = useField({ form: page.form, name })
  const { value } = field.state
  const error = field.state.meta.errors[0] as string | undefined
  const id = idOf.field(name)
  const about = [error && `${id}-error`, hint && `${id}-hint`]
  const props = {
    id,
    name,
    autoComplete,
    value,
    "aria-invalid": error !== undefined,
    "aria-describedby": about.filter(Boolean).join(" ") || undefined,
    onChange: ({ currentTarget }: { currentTarget: { value: string } }) =>
      field.handleChange(currentTarget.value),
  }
  const texts = (
    <>
      {/* Not an alert: Save puts the focus on the first, which reads it. */}
      <FieldError id={`${id}-error`} role={undefined}>
        {error}
      </FieldError>
      {hint ? (
        <FieldDescription id={`${id}-hint`}>{hint}</FieldDescription>
      ) : null}
    </>
  )
  if (type === "switch")
    return (
      <Field>
        <Field orientation="horizontal">
          <FieldLabel htmlFor={id}>{label}</FieldLabel>
          <Switch
            {...props}
            value="yes"
            checked={value === "yes"}
            onChange={() => field.handleChange(value === "yes" ? "" : "yes")}
          />
        </Field>
        {texts}
      </Field>
    )
  return (
    <Field>
      <FieldLabel htmlFor={id}>
        {label}
        {isOptional ? (
          <span className="text-meta text-muted-foreground">optional</span>
        ) : null}
      </FieldLabel>
      {type === "multiline" ? <Textarea {...props} rows={3} /> : null}
      {type === "zone" ? <ZoneInput page={page} {...props} /> : null}
      {type === "multiline" || type === "zone" ? null : (
        <Input {...props} {...KIND[type ?? "text"]} />
      )}
      {texts}
    </Field>
  )
}

const KIND = {
  text: { type: "text" },
  url: { type: "url", spellCheck: false, autoCapitalize: "none" },
  time: { type: "time" },
  money: { type: "text", inputMode: "decimal" },
  days: { type: "text", inputMode: "numeric" },
} as const

const ZONES = "time-zones"
const allZones = () => ["UTC", ...Intl.supportedValuesOf("timeZone")]

/** Typing looks for a zone in the browser's own list. */
function ZoneInput({
  page,
  ...props
}: { page: SectionPage } & ComponentProps<"input">) {
  const [zones] = useState(allZones)
  return (
    <>
      <Input {...props} type="text" list={ZONES} spellCheck={false} />
      <datalist id={ZONES}>
        {zones.map((zone) => (
          <option key={zone}>{zone}</option>
        ))}
      </datalist>
      <Button
        type="button"
        size="sm"
        variant="secondary"
        onClick={page.on.deviceZone}
      >
        Use this device’s time zone
      </Button>
    </>
  )
}
