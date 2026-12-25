// One section of Settings on a page of its own (docs/design/screens.md §3).
import { CheckIcon, LockSimpleIcon } from "@phosphor-icons/react"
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
import { Button, buttonVariants } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { FieldGroup } from "#/components/ui/field"
import { LoadingStatus } from "#/components/ui/skeleton"
import { Spinner } from "#/components/ui/spinner"
import { cn } from "#/lib/utils"
import { DidNotLoad } from "../did-not-load"
import { focusField } from "../form"
import { unlessGoing } from "../leaving"
import { staysFor } from "../page-watch"
import { hoursOf } from "./checks"
import { SettingsField } from "./fields"
import { OffersEditor } from "./offers-editor"
import { Changed } from "./changed"
import { Beside, Fold } from "./preview"
import {
  focusInvalid,
  type SectionPage,
  sectionPage,
  type SectionState,
  STATUS,
} from "./section-page"
import { type SectionId, sectionOf } from "./sections"
import { TRY_AGAIN } from "./settings-list-page"
import { WaitingCard } from "./waiting-card"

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
  useEffect(() => focusInvalid(invalid, document), [invalid])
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
                <DidNotLoad
                  what="Settings"
                  id={TRY_AGAIN}
                  onAgain={page.on.tryAgain}
                />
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
          className="flex items-center gap-2 outline-none"
        >
          {text.isError ? null : (
            <CheckIcon aria-hidden="true" className="size-5 text-brand" />
          )}
          {text.text}
        </p>
      ) : null}
      {text?.signIn ? (
        <a
          href={text.signIn}
          target="_blank"
          rel="noopener"
          className={cn(buttonVariants({ variant: "secondary" }), "sm:w-fit")}
        >
          Sign in, in a new tab
        </a>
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

/** Leaving would lose what you typed. The browser asks in its own words when
 *  you close or reload the page. */
function LeaveQuestion({ page }: { page: SectionPage }) {
  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: page.isDirty,
    enableBeforeUnload: unlessGoing(page.isDirty),
    withResolver: true,
  })
  useEffect(() => staysFor(page.isDirty), [page])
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
