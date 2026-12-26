// The notes on a lead's page: write one, change it, remove it (DN-74).
import {
  PencilSimpleIcon,
  TrashIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react"
import { type ReactNode, useEffect, useRef, useSyncExternalStore } from "react"
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert"
import { Button } from "#/components/ui/button"
import { FieldError } from "#/components/ui/field"
import { Spinner } from "#/components/ui/spinner"
import { Textarea } from "#/components/ui/textarea"
import { OFFLINE_WHY } from "#/modules/foundation/client"
import type { LeadNote, LeadPage } from "../../contract"
import { ago } from "../list/words"
import { Discard } from "./discard"
import { useKeptFocus } from "./kept-focus"
import {
  canSave,
  CLASH,
  EDIT_FIELD,
  editOf,
  type LeadNotes,
  lettersOver,
  MOST_NOTES,
  NEW_NOTE,
  NOTES,
  type NotesState,
  shownNotes,
  stillRemoved,
  undoOf,
} from "./notes"
import { Section } from "./section"

/** Off, and by keyboard still to be found. Without a connection it says why. */
const offFor = (offline: boolean, isOff = false) => ({
  disabled: offline || isOff,
  focusableWhenDisabled: true,
  "aria-describedby": offline ? OFFLINE_WHY : undefined,
})

type Props = { notes: LeadNotes; state: NotesState; offline: boolean }

export function Notes({
  lead,
  notes,
  offline,
  at,
  isOpenAtFirst,
}: {
  lead: Pick<LeadPage, "notes">
  notes: LeadNotes
  offline: boolean
  at: number
  isOpenAtFirst: boolean
}) {
  const now = useSyncExternalStore(notes.subscribe, notes.state, notes.state)
  const state = { ...now, removed: stillRemoved(lead.notes, now.removed) }
  const { focus, editing } = state
  const shown = shownNotes(lead.notes, state)
  useEffect(() => focusOn(focus, document), [focus])
  const all = { notes, state, offline }
  return (
    <>
      <Section
        id={NOTES}
        name="Notes"
        items={shown}
        count={lead.notes.length}
        nextCursor={null}
        more="idle"
        offline={offline}
        empty="Only you see these."
        isOpenAtFirst={isOpenAtFirst}
        staysOpen={shown.findIndex(isIn(editing)) > 0}
        onMore={() => {}}
        before={<NewNote {...all} many={lead.notes.length} />}
      >
        {(note) => <Note key={note.noteId} {...all} note={note} at={at} />}
      </Section>
      {/* Read out, whatever is in sight. There before its words. */}
      <output className="sr-only">{state.told}</output>
      <Discard
        title="Discard this note?"
        text="What you wrote isn’t saved."
        hasWords={notes.hasWords}
        isAsking={state.isAsking}
        onKeep={notes.keepWriting}
        onDiscard={notes.discard}
      />
    </>
  )
}

const isIn = (editing: NotesState["editing"]) => (note: LeadNote) =>
  note.noteId === editing?.note.noteId

/** Drawn at another place, the notes would send you there once more. */
const done = new WeakSet<object>()

/** In a field the cursor stands behind what is there. What it was meant for
 *  can be gone: then on their heading, not nowhere. */
export function focusOn(
  focus: NotesState["focus"],
  page: Pick<Document, "getElementById" | "activeElement" | "body">
) {
  if (!focus || done.has(focus)) return
  done.add(focus)
  const { activeElement: has, body } = page
  if (focus.isIfLost && has && has !== body) return
  const field = page.getElementById(focus.field) ?? page.getElementById(NOTES)
  field?.focus()
  // Folded away, it can't have it.
  if (page.activeElement !== field) page.getElementById(NOTES)?.focus()
  if (field instanceof HTMLTextAreaElement)
    field.setSelectionRange(field.value.length, field.value.length)
}

function NewNote({ notes, state, offline, many }: Props & { many: number }) {
  const { draft, busy, failed } = state
  const isBusy = busy === NEW_NOTE
  const isFull = many >= MOST_NOTES
  if (isFull && !draft)
    return (
      <p className="text-meta text-muted-foreground">
        {MOST_NOTES} notes is the most. Remove one to write another.
      </p>
    )
  return (
    <Writing
      id={NEW_NOTE}
      label="Write a note"
      text={draft}
      isBusy={isBusy}
      onType={notes.write}
      onSave={notes.save}
    >
      {failed?.at === NEW_NOTE ? <Failed words={failed.words} /> : null}
      {isFull && !failed ? (
        <p className="text-meta text-muted-foreground">
          {MOST_NOTES} notes is the most. Remove one to save this.
        </p>
      ) : null}
      {draft.trim() ? (
        <div className="flex justify-end">
          <Save
            isBusy={isBusy}
            isOff={busy !== null || !canSave(draft)}
            offline={offline}
          >
            {failed?.at === NEW_NOTE ? "Try again" : "Save note"}
          </Save>
        </div>
      ) : null}
    </Writing>
  )
}

/** A field for a note, with what is wrong with it. */
function Writing({
  id,
  label,
  text,
  isBusy,
  onType,
  onSave,
  onEscape,
  children,
}: {
  id: string
  label: string
  text: string
  isBusy: boolean
  onType: (text: string) => void
  onSave: () => Promise<void>
  onEscape?: () => void
  children: ReactNode
}) {
  const over = lettersOver(text)
  const isLong = over > 0
  const field = useRef<HTMLTextAreaElement>(null)
  useKeptFocus(field)
  return (
    <form
      method="post"
      className="flex flex-col gap-2"
      onSubmit={submits(onSave)}
    >
      <Textarea
        ref={field}
        id={id}
        aria-label={label}
        placeholder={label}
        className="max-h-64 min-h-12"
        value={text}
        readOnly={isBusy}
        aria-invalid={isLong ? true : undefined}
        aria-describedby={isLong ? `${id}-error` : undefined}
        onChange={({ target }) => onType(target.value)}
        onKeyDown={onEscape && onlyEscape(onEscape)}
      />
      {isLong ? (
        <FieldError id={`${id}-error`}>
          That’s {over.toLocaleString("en")} character{over === 1 ? "" : "s"}{" "}
          too long.
        </FieldError>
      ) : null}
      {children}
    </form>
  )
}

const Save = ({
  isBusy,
  isOff,
  offline,
  children,
}: {
  isBusy: boolean
  isOff: boolean
  offline: boolean
  children: ReactNode
}) => (
  <Button type="submit" size="sm" {...offFor(offline, isOff)}>
    {isBusy ? <Spinner aria-hidden="true" /> : null}
    {isBusy ? "Saving…" : children}
  </Button>
)

const Failed = ({ words }: { words: string }) => (
  <Alert variant="destructive">
    <WarningCircleIcon aria-hidden="true" />
    <AlertTitle>Not done</AlertTitle>
    <AlertDescription>{words}</AlertDescription>
  </Alert>
)

function Note(props: Props & { note: LeadNote; at: number }) {
  const { note, at, notes, state, offline } = props
  const { noteId, text, createdAt, updatedAt } = note
  const { editing, removed, busy, failed } = state
  if (editing?.note.noteId === noteId)
    return editing.clash ? (
      <Clash {...props} clash={editing.clash} text={editing.text} />
    ) : (
      <Edit {...props} text={editing.text} />
    )
  const off = offFor(offline, busy !== null)
  const on = notes.on(noteId)
  const problem =
    failed?.at === noteId ? <Failed words={failed.words} /> : undefined
  if (removed.some((one) => one.noteId === noteId))
    return (
      <div className="flex flex-col gap-2">
        <div className="flex min-h-11 items-center justify-between gap-3 text-meta text-muted-foreground">
          Note removed
          <Button
            id={undoOf(noteId)}
            type="button"
            variant="ghost"
            size="sm"
            onClick={on.bringBack}
            {...off}
          >
            Undo
          </Button>
        </div>
        {problem}
      </div>
    )
  const written = ago(createdAt, at)
  const start = text.length > 40 ? `${text.slice(0, 40)}…` : text
  return (
    <article className="flex flex-col gap-1">
      <p className="whitespace-pre-wrap wrap-anywhere">{text}</p>
      <div className="flex items-center justify-between gap-2">
        <p className="text-meta text-muted-foreground">
          {written}
          {+updatedAt > +createdAt ? `, changed ${ago(updatedAt, at)}` : ""}
        </p>
        <div className="-mr-2 flex">
          <Button
            id={editOf(noteId)}
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Edit the note of ${written}: ${start}`}
            onClick={on.edit}
            {...off}
          >
            <PencilSimpleIcon aria-hidden="true" />
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove the note of ${written}: ${start}`}
            onClick={on.remove}
            {...off}
          >
            {busy === noteId ? (
              <Spinner aria-hidden="true" />
            ) : (
              <TrashIcon aria-hidden="true" />
            )}
          </Button>
        </div>
      </div>
      {problem}
    </article>
  )
}

type Changing = Props & { note: LeadNote; text: string }

function Edit({
  notes,
  state: { busy, failed },
  offline,
  note,
  text,
}: Changing) {
  const isBusy = busy === note.noteId
  const hasFailed = failed?.at === note.noteId
  return (
    <Writing
      id={EDIT_FIELD}
      label="Edit the note"
      text={text}
      isBusy={isBusy}
      onType={notes.rewrite}
      onSave={notes.saveEdit}
      onEscape={notes.cancel}
    >
      {hasFailed ? <Failed words={failed.words} /> : null}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isBusy}
          focusableWhenDisabled
          onClick={notes.cancel}
        >
          Cancel
        </Button>
        <Save
          isBusy={isBusy}
          isOff={busy !== null || !canSave(text)}
          offline={offline}
        >
          {hasFailed ? "Try again" : "Save"}
        </Save>
      </div>
    </Writing>
  )
}

/** Another device was here first: nothing is lost before you say so. */
function Clash({
  notes,
  state: { busy },
  offline,
  text,
  clash,
}: Changing & { clash: LeadNote | "removed" }) {
  const isRemoved = clash === "removed"
  return (
    <section aria-labelledby={CLASH} className="flex flex-col gap-3">
      <h3 id={CLASH} tabIndex={-1} className="text-body-strong outline-none">
        {isRemoved
          ? "Removed on another device"
          : "This note changed on another device"}
      </h3>
      <p>Yours isn’t saved yet.</p>
      <dl className="grid gap-2 whitespace-pre-wrap wrap-anywhere [&_dt]:text-meta [&_dt]:text-muted-foreground *:rounded-lg *:border *:p-3">
        {isRemoved ? null : (
          <div>
            <dt>Other device</dt>
            <dd>{clash.text}</dd>
          </div>
        )}
        <div>
          <dt>Yours</dt>
          <dd>{text}</dd>
        </div>
      </dl>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={notes.useTheirs}
          {...offFor(false, busy !== null)}
        >
          {isRemoved ? "Discard yours" : "Use theirs"}
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={() => void notes.keepMine()}
          {...offFor(offline, busy !== null)}
        >
          {isRemoved ? "Save as a new note" : "Keep mine"}
        </Button>
      </div>
    </section>
  )
}

export const submits =
  (save: () => Promise<void>) => (event: { preventDefault: () => void }) => {
    event.preventDefault()
    void save()
  }

export const onlyEscape =
  (leave: () => void) =>
  (event: { key: string; stopPropagation: () => void }) => {
    if (event.key !== "Escape") return
    // Or the question it opens hears the same key, and closes.
    event.stopPropagation()
    leave()
  }
