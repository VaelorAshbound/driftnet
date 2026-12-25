// Setting the monthly cap (docs/design/screens.md §4, "Set the cap").
import { useEffect, useState } from "react"
import { Button } from "#/components/ui/button"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import { Spinner } from "#/components/ui/spinner"
import { capLevel } from "#/lib/spend-cap"
import type { SpendSummary } from "../../contract"
import { OFFLINE, OFFLINE_WHY } from "../devices/passkeys-flow"
import { staysFor } from "../page-watch"
import { centsOf } from "../settings/draft"
import {
  CAP_CHANGED,
  CAP_FIELD,
  type CapForm as Form,
  type CostsPage,
  type CostsState,
  EDIT,
} from "./costs-page"
import { cap, money } from "./words"

const LABELS = {
  off: "Set a cap",
  calm: "Change the cap",
  near: "Change the cap",
  reached: "Raise the cap",
}

/** The button, and once you tap it the form. */
export function CapControl({
  page,
  state: { form, said, busy, offline },
  view,
}: {
  page: CostsPage
  state: CostsState
  view: SpendSummary
}) {
  const level = capLevel(view.spentCents, view.capCents)
  return (
    <>
      {/* There before its words, or a screen reader misses them. */}
      <output className="block text-body empty:sr-only">{said}</output>
      {offline ? <p id={OFFLINE_WHY}>{OFFLINE}</p> : null}
      {form ? (
        <CapForm {...{ page, form, busy, offline, view }} />
      ) : (
        <Button
          id={EDIT}
          type="button"
          variant={
            level === "off" || level === "reached" ? "default" : "secondary"
          }
          disabled={offline}
          focusableWhenDisabled
          aria-describedby={offline ? OFFLINE_WHY : undefined}
          className="w-full sm:w-fit"
          onClick={page.on.edit}
        >
          {LABELS[level]}
        </Button>
      )}
    </>
  )
}

const PAUSES = "costs-cap-pauses"
const DONE_TYPING = 1000

/** In sight at once. Read out when you stop typing: on the way to 75 there is
 *  a 7, for which it is true. */
function Pauses({ text }: { text: string }) {
  const [said, setSaid] = useState("")
  useEffect(() => {
    const timer = setTimeout(setSaid, DONE_TYPING, text)
    return () => clearTimeout(timer)
  }, [text])
  return (
    <>
      {text ? (
        <p id={PAUSES} aria-hidden="true">
          {text}
        </p>
      ) : null}
      <output className="sr-only">{said}</output>
    </>
  )
}

function CapForm({
  page,
  form: { text, error, isWrong, aloud, theirs },
  busy,
  offline,
  view: { spentCents },
}: {
  page: CostsPage
  form: Form
  busy: boolean
  offline: boolean
  view: SpendSummary
}) {
  const about = [error && "costs-cap-error", "costs-cap-hint"]
  const cents = centsOf(text)
  const mine = Number.isNaN(cents) ? "" : ` (${cap(cents)})`
  const pauses =
    cents <= spentCents && spentCents > 0
      ? `${money(spentCents)} is already spent this month, so AI pauses as soon as you save.`
      : ""
  const why = [offline && OFFLINE_WHY, pauses && PAUSES].filter(Boolean)
  useEffect(() => staysFor(page.hasTyped), [page])
  return (
    <form
      method="post"
      noValidate
      onSubmit={page.on.submit}
      className="flex flex-col gap-4"
    >
      <Field>
        <FieldLabel htmlFor={CAP_FIELD}>Monthly cap, in dollars</FieldLabel>
        <Input
          id={CAP_FIELD}
          name="cap"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          readOnly={busy}
          aria-invalid={isWrong}
          aria-describedby={about.filter(Boolean).join(" ")}
          onChange={page.on.type}
          onKeyDown={page.on.key}
        />
        {/* Said once: by the focus that Save puts on the field, or as an alert
            when it is there already. */}
        <FieldError
          key={aloud}
          id="costs-cap-error"
          role={aloud ? "alert" : undefined}
        >
          {error}
        </FieldError>
        <FieldDescription id="costs-cap-hint">
          AI stops before this month’s total goes over it. Other services are
          counted, not stopped.
        </FieldDescription>
      </Field>
      <Pauses text={pauses} />
      <output className="sr-only">{busy ? "Saving…" : ""}</output>
      {theirs ? (
        <h3 id={CAP_CHANGED} tabIndex={-1} className="text-body-strong">
          The cap changed on another device: {cap(theirs.capCents)}.
        </h3>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button
          type="submit"
          disabled={busy || offline}
          focusableWhenDisabled
          aria-describedby={why.join(" ") || undefined}
        >
          {busy ? (
            <Spinner aria-hidden="true" data-icon="inline-start" />
          ) : null}
          {busy ? "Saving…" : theirs ? `Keep mine${mine}` : "Save cap"}
        </Button>
        <Button
          type="button"
          variant="secondary"
          disabled={busy}
          focusableWhenDisabled
          onClick={theirs ? page.on.useTheirs : page.on.cancel}
        >
          {theirs ? `Use theirs (${cap(theirs.capCents)})` : "Cancel"}
        </Button>
      </div>
    </form>
  )
}
