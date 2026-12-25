// What to keep, when another device saved the same section (DN-22).
import { useSelector } from "@tanstack/react-form"
import { Button } from "#/components/ui/button"
import { CONFLICT, type SectionPage, type SectionState } from "./section-page"
import { differences } from "./words"

/** Another device saved this section since you opened it. */
export function Changed({
  page,
  state: { conflict, offline },
}: {
  page: SectionPage
  state: SectionState
}) {
  const mine = useSelector(page.form.store, (form) => form.values)
  if (!conflict) return null
  const rows = differences(page.id, conflict.theirs, mine)
  return (
    <section
      aria-labelledby={CONFLICT}
      className="flex flex-col gap-4 rounded-lg border p-4"
    >
      <h2 id={CONFLICT} tabIndex={-1} className="text-heading outline-none">
        This section changed on another device
      </h2>
      <p>Nothing is saved yet. Pick which to keep.</p>
      <ul className="list-[''] divide-y">
        {rows.map(({ label, theirs, mine: yours }) => (
          <li key={label} className="flex flex-col gap-1 py-3">
            <h3 className="text-body-strong">{label}</h3>
            <dl className="grid grid-cols-2 gap-x-3 whitespace-pre-line [&_dt]:text-meta [&_dt]:text-muted-foreground">
              <div>
                <dt>Other device</dt>
                <dd>{theirs}</dd>
              </div>
              <div>
                <dt>Yours</dt>
                <dd>{yours}</dd>
              </div>
            </dl>
          </li>
        ))}
      </ul>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="secondary" onClick={page.useTheirs}>
          Use theirs
        </Button>
        <Button
          type="button"
          disabled={offline}
          focusableWhenDisabled
          onClick={page.on.keepMine}
        >
          Keep mine
        </Button>
      </div>
    </section>
  )
}
