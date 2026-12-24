// One section of Settings on a page of its own (docs/design/screens.md §3).
import { CaretDownIcon, CheckIcon, LockSimpleIcon } from "@phosphor-icons/react"
import { useSelector } from "@tanstack/react-form"
import { useBlocker } from "@tanstack/react-router"
import { useEffect, useState, useSyncExternalStore } from "react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "#/components/ui/alert-dialog"
import { Button } from "#/components/ui/button"
import { Card, CardContent, CardHeader } from "#/components/ui/card"
import { focusRing } from "#/components/ui/control-states"
import { FieldGroup } from "#/components/ui/field"
import { LoadingStatus } from "#/components/ui/skeleton"
import { Spinner } from "#/components/ui/spinner"
import { cn } from "#/lib/utils"
import { focusField } from "../form"
import { hoursOf } from "./checks"
import { type Draft, draftOf } from "./draft"
import { SettingsField } from "./fields"
import { OffersEditor } from "./offers-editor"
import { Preview } from "./preview"
import {
  CONFLICT,
  type SectionPage,
  sectionPage,
  type SectionState,
  STATUS,
  TRY_AGAIN,
} from "./section-page"
import { type SectionId, sectionOf } from "./sections"
import { WaitingCard } from "./waiting-card"
import { differences } from "./words"

type Props = { page: SectionPage; state: SectionState }

export default function SectionForm({
  id,
  page: given,
}: {
  id: SectionId
  page?: SectionPage
}) {
  const [page] = useState(() => given ?? sectionPage(id))
  const state = useSyncExternalStore(page.subscribe, page.state, page.state)
  const { loaded, failed, focus, invalid } = state
  useEffect(() => page.watch(window), [page])
  useEffect(() => focusField(focus, document), [focus])
  useEffect(() => {
    if (invalid > 0) focusFirstInvalid(document)
  }, [invalid])
  return (
    <>
      <LoadingStatus>{loaded || failed ? "" : "Loading"}</LoadingStatus>
      {/* Read out, whatever is in sight. There before its words. */}
      <output className="sr-only">{state.told}</output>
      {loaded || failed ? (
        <Card className="wrap-anywhere">
          <CardContent>
            {loaded ? (
              <TheForm {...{ page, state }} />
            ) : (
              <div className="flex flex-col items-start gap-4">
                <p role="alert">Settings didn’t load.</p>
                <Button
                  id={TRY_AGAIN}
                  type="button"
                  variant="secondary"
                  onClick={page.on.tryAgain}
                >
                  Try again
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <WaitingCard />
      )}
      {loaded ? <Beside page={page} /> : null}
      <LeaveQuestion page={page} />
    </>
  )
}

function focusFirstInvalid(page: Document) {
  page.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
}

function TheForm({ page, state }: Props) {
  const section = sectionOf(page.id)
  return (
    <form
      method="post"
      noValidate
      onSubmit={page.on.submit}
      className="flex flex-col gap-6"
    >
      <Changed {...{ page, state }} />
      {/* As it is sent, it can't change any more. */}
      <fieldset disabled={state.busy} className="contents">
        <legend className="sr-only">{section?.title}</legend>
        <FieldGroup
          className={cn(
            // From and until side by side, where there is room for a time.
            page.id === "schedule" &&
              "min-[360px]:grid min-[360px]:grid-cols-2 min-[360px]:gap-x-3 min-[360px]:*:not-has-[[type=time]]:col-span-2"
          )}
        >
          {section?.fields.map((spec) => (
            <SettingsField
              key={spec.key}
              page={page}
              name={`fields.${spec.key}`}
              spec={spec}
              isOptional={!spec.missing && spec.type !== "switch"}
            />
          ))}
          {page.id === "offers" ? <OffersEditor page={page} /> : null}
          {page.id === "schedule" ? <Hours page={page} /> : null}
          {page.id === "legal" ? (
            <p className="flex items-start gap-2 text-meta text-muted-foreground">
              <LockSimpleIcon aria-hidden="true" className="size-5 shrink-0" />
              Kept apart from the other settings.
            </p>
          ) : null}
        </FieldGroup>
      </fieldset>
      <Fold page={page} />
      <SaveBar {...{ page, state }} />
    </form>
  )
}

const OFFLINE = "settings-offline"

/** Only when there is something to save, or to say about it. */
function SaveBar({ page, state: { said, busy, offline, conflict } }: Props) {
  const isDirty = useSelector(page.form.store, (form) => !form.isDefaultValue)
  if (conflict) return null
  const text = said && (said.isError || !isDirty) ? said : null
  return (
    <div className="flex flex-col gap-3 empty:hidden">
      {text ? (
        <p
          id={STATUS}
          tabIndex={-1}
          role={text.isError ? "alert" : undefined}
          className="flex items-center gap-2 outline-none"
        >
          {text.isError ? null : (
            <CheckIcon aria-hidden="true" className="size-5 text-brand" />
          )}
          {text.text}
        </p>
      ) : null}
      {isDirty ? (
        <div className="flex flex-col gap-3 sm:flex-row">
          <Button
            type="submit"
            disabled={offline || busy}
            focusableWhenDisabled
            aria-describedby={offline ? OFFLINE : undefined}
          >
            {busy ? <Spinner aria-hidden="true" /> : null}
            {busy ? "Saving…" : "Save"}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            focusableWhenDisabled
            onClick={page.discard}
          >
            Discard
          </Button>
        </div>
      ) : null}
      {isDirty && offline ? (
        <p id={OFFLINE} className="text-meta text-muted-foreground">
          Saving needs a connection. Your changes stay here until you’re back
          online.
        </p>
      ) : null}
    </div>
  )
}

/** Another device saved this section since you opened it. */
function Changed({ page, state: { conflict, offline } }: Props) {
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

/** The hours in words, and whether they get in each other's way. */
function Hours({ page }: { page: SectionPage }) {
  const values = useSelector(page.form.store, (form) => form.values)
  const hours = hoursOf(values)
  return (
    <output className="flex flex-col gap-2 text-meta text-muted-foreground">
      {hours ? <span>{hours.text}</span> : null}
      {hours?.overlaps ? (
        <span className="text-foreground">
          The send window overlaps quiet hours. Emails still go out then;
          notifications wait.
        </span>
      ) : null}
    </output>
  )
}

/** The sections whose details others see, and the one they never do. */
const SEEN: SectionId[] = ["identity", "company", "legal"]

/** What is typed here, and what is saved of the other sections. */
function useSeen(page: SectionPage) {
  const typed = useSelector(page.form.store, (form) => form.values)
  const { settings } = useSyncExternalStore(
    page.list.subscribe,
    page.list.state,
    page.list.state
  )
  const of = (id: "identity" | "company"): Draft["fields"] =>
    page.id === id
      ? typed.fields
      : draftOf(id, settings?.[id].value ?? null).fields
  return { identity: of("identity"), company: of("company") }
}

/** On a phone: folded, under the fields. */
function Fold({ page }: { page: SectionPage }) {
  const seen = useSeen(page)
  if (!SEEN.includes(page.id)) return null
  return (
    <details className="group/fold lg:hidden">
      <summary
        className={cn(
          focusRing,
          "flex min-h-11 cursor-pointer items-center justify-between rounded-lg text-body-strong text-brand"
        )}
      >
        <h2>Preview</h2>
        <CaretDownIcon
          aria-hidden="true"
          className="size-5 transition-transform duration-200 ease-out group-open/fold:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <Preview {...seen} />
    </details>
  )
}

/** On a wide screen: the side column (app.css, Columns). It stays in sight
 *  as the form scrolls. */
function Beside({ page }: { page: SectionPage }) {
  const seen = useSeen(page)
  if (!SEEN.includes(page.id)) return null
  return (
    <section
      aria-labelledby="preview-title"
      className="absolute top-(--screen-top) bottom-(--screen-bottom) left-full ml-(--gutter) hidden w-(--side-width) lg:block"
    >
      <Card className="sticky top-(--screen-top)">
        <CardHeader>
          <h2 id="preview-title" className="text-heading">
            Preview
          </h2>
        </CardHeader>
        <CardContent>
          <Preview {...seen} />
        </CardContent>
      </Card>
    </section>
  )
}

/** Leaving would lose what you typed. The browser asks in its own words when
 *  you close or reload the page. */
function LeaveQuestion({ page }: { page: SectionPage }) {
  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: page.isAtStake,
    enableBeforeUnload: page.isAtStake,
    withResolver: true,
  })
  return (
    <AlertDialog open={status === "blocked"} onOpenChange={reset}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>
            Your changes to {sectionOf(page.id)?.title} aren’t saved yet.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <Button type="button" variant="destructive" onClick={proceed}>
            Discard changes
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
