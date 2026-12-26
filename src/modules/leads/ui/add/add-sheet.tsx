// "Add a lead" (docs/design/screens.md §5): one field that takes a website or
// a name, and a note. What it does: add-lead.ts.
import {
  GlobeIcon,
  PlusIcon,
  ProhibitIcon,
  StorefrontIcon,
  WarningCircleIcon,
  WifiSlashIcon,
} from "@phosphor-icons/react"
import { type ReactNode, useEffect, useSyncExternalStore } from "react"
import { round } from "#/components/shell/top-bar"
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert"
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
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "#/components/ui/drawer"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import { Spinner } from "#/components/ui/spinner"
import { Textarea } from "#/components/ui/textarea"
import { cn } from "#/lib/utils"
import { OFFLINE_WHY } from "#/modules/foundation/client"
import {
  type AddLead,
  type AddState,
  isTried,
  NOTE,
  read,
  type Said,
  type Typed,
  WHAT,
} from "./add-lead"
import { ADD } from "../list/places"

/** Off without a connection, and it says why. */
const needsConnection = (offline: boolean) =>
  offline ? { "aria-disabled": true, "aria-describedby": OFFLINE_WHY } : {}

type Opens = { sheet: Pick<AddLead, "open">; offline: boolean }

/** In the top row. */
export const AddRound = ({ sheet, offline }: Opens) => (
  <button
    id={ADD}
    type="button"
    aria-label="Add a lead"
    onClick={sheet.open}
    className={cn("glass", round, offline && "[&>svg]:opacity-50")}
    {...needsConnection(offline)}
  >
    <PlusIcon aria-hidden="true" />
  </button>
)

/** While there are none. */
export const AddButton = ({ sheet, offline }: Opens) => (
  <Button
    id={ADD}
    type="button"
    onClick={sheet.open}
    {...needsConnection(offline)}
  >
    <PlusIcon aria-hidden="true" />
    Add a lead
  </Button>
)

/** The cursor stays where it was: what is typed there may be long. */
export const focusOn = (
  focus: AddState["focus"],
  page: Pick<Document, "getElementById">
) => page.getElementById(focus?.field ?? "")?.focus()

/** You can type at once. Not on a phone: its keyboard would jump up over a
 *  sheet you haven't seen yet. */
export function startOn(on: {
  document: Pick<Document, "getElementById">
  matchMedia: (query: string) => { matches: boolean }
}) {
  const field = on.document.getElementById(WHAT)
  const isFinger = on.matchMedia("(pointer: coarse)").matches
  return (
    (isFinger ? field?.closest<HTMLElement>("[role=dialog]") : field) ?? null
  )
}
const startHere = () => startOn(window)

export function whatIsLost(state: Pick<AddState, "what" | "note" | "tries">) {
  if (state.tries.length === 0) return "What you typed isn’t saved."
  if (isTried(state))
    return "There was no answer, so it may be in your leads already."
  return "A try before this may be in your leads. What you changed since isn’t saved."
}

/** The one that opened it can be gone: then the other one. */
const backTo = () => document.getElementById(ADD)

export function AddSheet({ sheet }: { sheet: AddLead }) {
  const state = useSyncExternalStore(sheet.subscribe, sheet.state, sheet.state)
  useEffect(() => sheet.watch(window), [sheet])
  const { focus } = state
  useEffect(() => focusOn(focus, document), [focus])
  return (
    <>
      <Drawer
        open={state.isOpen}
        onOpenChange={sheet.on.change}
        showSwipeHandle
      >
        {/* Solid: red words on the see-through one were 3.6:1 by day. */}
        <DrawerContent
          className="mx-auto max-w-120 bg-glass-solid backdrop-filter-none"
          initialFocus={startHere}
          finalFocus={backTo}
        >
          <DrawerHeader>
            <DrawerTitle>Add a lead</DrawerTitle>
            <DrawerDescription className="sr-only">
              A website or a name, and a note if you like.
            </DrawerDescription>
          </DrawerHeader>
          <AddForm sheet={sheet} state={state} />
        </DrawerContent>
      </Drawer>
      <AlertDialog open={state.isAsking} onOpenChange={sheet.keep}>
        <AlertDialogContent className="bg-glass-solid backdrop-filter-none">
          <AlertDialogHeader>
            <AlertDialogTitle>Discard this lead?</AlertDialogTitle>
            <AlertDialogDescription>{whatIsLost(state)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            {/* First, so it has the focus: Enter loses nothing. */}
            <AlertDialogCancel>Keep writing</AlertDialogCancel>
            <Button type="button" variant="destructive" onClick={sheet.discard}>
              Discard
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

type Props = { sheet: AddLead; state: AddState }

function addWord({ isSending, said }: AddState) {
  if (isSending) return "Adding…"
  const isAgain = said?.kind === "failed" || said?.kind === "not-added"
  return isAgain ? "Try again" : "Add"
}

export function AddForm({ sheet, state }: Props) {
  const { what, note, problem, said, isSending, offline } = state
  return (
    <form method="post" noValidate onSubmit={sheet.on.submit}>
      <FieldGroup className="p-4">
        {said ? <Answer sheet={sheet} said={said} offline={offline} /> : null}
        {offline ? (
          <Alert polite>
            <WifiSlashIcon aria-hidden="true" />
            <AlertTitle>You’re offline</AlertTitle>
            <AlertDescription>
              What you typed stays here until you’re back.
            </AlertDescription>
          </Alert>
        ) : null}
        <Field data-invalid={problem.what ? true : undefined}>
          <FieldLabel htmlFor={WHAT}>Website or name</FieldLabel>
          <Input
            id={WHAT}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="done"
            readOnly={isSending}
            aria-invalid={problem.what ? true : undefined}
            aria-describedby={problem.what ? `${WHAT}-error` : `${WHAT}-hint`}
            value={what}
            onChange={sheet.on.what}
          />
          {problem.what ? (
            <FieldError id={`${WHAT}-error`} role={undefined}>
              {problem.what}
            </FieldError>
          ) : (
            <FieldDescription
              id={`${WHAT}-hint`}
              className="flex min-h-5 items-center gap-1.5"
            >
              <Understood typed={read(what)} />
            </FieldDescription>
          )}
        </Field>
        <Field data-invalid={problem.note ? true : undefined}>
          <FieldLabel htmlFor={NOTE}>
            Note
            <span className="font-normal text-muted-foreground">
              if you like
            </span>
          </FieldLabel>
          <Textarea
            id={NOTE}
            className="max-h-48"
            readOnly={isSending}
            aria-invalid={problem.note ? true : undefined}
            aria-describedby={problem.note ? `${NOTE}-error` : undefined}
            value={note}
            onChange={sheet.on.note}
          />
          {problem.note ? (
            <FieldError id={`${NOTE}-error`} role={undefined}>
              {problem.note}
            </FieldError>
          ) : null}
        </Field>
        <div className="flex gap-3">
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            disabled={isSending}
            focusableWhenDisabled
            onClick={sheet.close}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            className="flex-1"
            disabled={isSending || offline}
            focusableWhenDisabled
          >
            {isSending ? <Spinner aria-hidden="true" /> : null}
            {addWord(state)}
          </Button>
        </div>
      </FieldGroup>
    </form>
  )
}

/** Says back what it took it for, while you type. */
function Understood({ typed }: { typed: Typed }) {
  if (typed.kind === "site")
    return (
      <>
        <GlobeIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="wrap-anywhere">A website: {typed.shown}</span>
      </>
    )
  if (typed.kind === "name")
    return (
      <>
        <StorefrontIcon aria-hidden="true" className="size-4 shrink-0" />
        <span>A name. A website finds more.</span>
      </>
    )
  return "One of the two is enough."
}

type Words = { icon: ReactNode; title: string; text: string }

const ANSWERS: Record<Exclude<Said["kind"], "limited">, Words> = {
  failed: {
    icon: <WarningCircleIcon aria-hidden="true" />,
    title: "No answer from Driftnet",
    text: "It may have been added. Trying again won’t add it twice.",
  },
  "not-added": {
    icon: <WarningCircleIcon aria-hidden="true" />,
    title: "No answer from Driftnet",
    text: "What you typed isn’t added yet.",
  },
  blocked: {
    icon: <ProhibitIcon aria-hidden="true" />,
    title: "They asked to be deleted",
    text: "So they can’t be added again.",
  },
  full: {
    icon: <StorefrontIcon aria-hidden="true" />,
    title: "You have this one already",
    text: "It has 100 notes, and that’s the most. Nothing was saved.",
  },
  unsure: {
    icon: <WarningCircleIcon aria-hidden="true" />,
    title: "This may be in your leads already",
    text: "A try before this one had no answer, but it came through.",
  },
}

const wordsOf = (said: Said): Words =>
  said.kind === "limited"
    ? {
        icon: <WarningCircleIcon aria-hidden="true" />,
        title: "Wait a moment",
        text: said.words,
      }
    : ANSWERS[said.kind]

type Told = { sheet: AddLead; said: Said; offline: boolean }

function Answer({ sheet, said, offline }: Told) {
  const { icon, title, text } = wordsOf(said)
  return (
    <Alert>
      {icon}
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {text}
        {said.kind === "unsure" ? (
          <span className="mt-3 flex flex-wrap gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={offline}
              focusableWhenDisabled
              onClick={sheet.on.look}
            >
              Look
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={offline}
              focusableWhenDisabled
              onClick={sheet.on.sendAsNew}
            >
              Add it as a new one
            </Button>
          </span>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}
