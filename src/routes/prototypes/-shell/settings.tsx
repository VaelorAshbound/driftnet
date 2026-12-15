// DN-12 run 3: Settings, three ways to edit it (the variant axis).
//   1 Drill in: a list of sections; each opens its own page with Save.
//   2 Cards: every section read-only; Edit opens the sheet (phone) or a
//     panel in the side column (wide).
//   3 One page: every field editable in place; a changed section shows its
//     own Save and Discard.
// The sections, their fields and the save rules are shared (C2: one
// version per section, CONFLICT and VALIDATION_FAILED).
import { useEffect, useRef, useState, type ReactNode } from "react"
import {
  FIRST_RUN,
  SECTIONS,
  THEIRS,
  VALUES,
  ZONES,
  isSet,
  sectionOf,
  type FieldSpec,
  type Fields,
  type OfferRow,
  type SectionId,
  type Values,
} from "./account-data"
import {
  Card,
  Dialog,
  Field,
  LoadFailed,
  Loading,
  Note,
  Page,
  SAVE_MS,
  Toggle,
  useOnline,
  useWide,
} from "./account-ui"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerKeyboard,
  DrawerTitle,
} from "./drawer"
import { ActionIcon, UiIcon } from "./icons"
import { Badge } from "./parts"
import { LOAD_MS } from "./stage"
import { useSubPage } from "./subpage"

export type Model = "drill" | "cards" | "page"
export type SettingsState =
  | "ready"
  | "loading"
  | "firstrun"
  | "editing"
  | "invalid"
  | "conflict"
  | "offline"
  | "error"
  | "nooffers"
  | "leaving"

type Status = "idle" | "saving" | "saved"
type Errors = Record<string, string>
/** A draft offer can be marked removed: it stays as "Removed · Undo" until
 *  you save or leave. */
type DraftOffer = OfferRow & { removed?: boolean }
type Drafts = {
  identity?: Fields
  legal?: Fields
  company?: Fields
  offers?: DraftOffer[]
  goals?: Fields
  schedule?: Fields
}

const MY_EDIT: Fields = {
  ...VALUES.identity,
  signature: "Vaelor Ashbound\nRuntimeDrift · fast, careful web work",
}
const BAD_EDIT: Fields = {
  ...VALUES.identity,
  portfolioUrl: "runtimedrift",
  signature:
    "Vaelor Ashbound\nRuntimeDrift · runtimedrift.dev\nFast fixes for slow sites\nBook a call any weekday",
}

function startValues(state: SettingsState): Values {
  if (state === "firstrun") return FIRST_RUN
  if (state === "nooffers") return { ...VALUES, offers: [] }
  return VALUES
}
function startDrafts(state: SettingsState): Drafts {
  if (state === "editing" || state === "leaving" || state === "conflict")
    return { identity: MY_EDIT }
  if (state === "invalid") return { identity: BAD_EDIT }
  return {}
}

// Checks, in the words the page shows. The server checks again
// (VALIDATION_FAILED); these keep you from a round trip.

const MONEY = /^\$?\s*\d{1,3}(,\d{3})*(\.\d{1,2})?$|^\$?\s*\d+(\.\d{1,2})?$/
function cents(text: string): number | null {
  const clean = text.trim()
  if (!MONEY.test(clean)) return null
  return Math.round(Number(clean.replace(/[$,\s]/g, "")) * 100)
}
function isUrl(text: string): boolean {
  if (!/^https?:\/\//.test(text)) return false
  return URL.canParse(text)
}

export function problems(id: SectionId, value: Values[SectionId]): Errors {
  const out: Errors = {}
  if (Array.isArray(value)) {
    for (const row of value as DraftOffer[]) {
      if (row.removed) continue
      if (!row.name.trim()) out[`${row.id}.name`] = "Give the offer a name."
      const from = cents(row.from)
      const to = cents(row.to)
      if (from === null) out[`${row.id}.from`] = "Enter an amount, like 1,200."
      if (to === null) out[`${row.id}.to`] = "Enter an amount, like 1,200."
      if (from !== null && to !== null && from > to)
        out[`${row.id}.from`] = "“From” is more than “to”."
      const fromDays = Number(row.fromDays)
      const toDays = Number(row.toDays)
      if (!Number.isInteger(fromDays) || fromDays < 1)
        out[`${row.id}.fromDays`] = "Whole days, 1 or more."
      if (!Number.isInteger(toDays) || toDays < 1)
        out[`${row.id}.toDays`] = "Whole days, 1 or more."
      if (fromDays > toDays && !out[`${row.id}.fromDays`])
        out[`${row.id}.fromDays`] = "More days than the upper end."
    }
    return out
  }
  const need = (key: string, message: string) => {
    if (!value[key]?.trim()) out[key] = message
  }
  if (id === "identity") {
    need("publicName", "Enter the name you sign with.")
    need("brand", "Enter the brand.")
    for (const key of ["portfolioUrl", "teamUrl"]) {
      const text = value[key]?.trim() ?? ""
      if (text && !isUrl(text))
        out[key] = "Enter a full address, starting with https://"
    }
    const signature = value.signature ?? ""
    const lines = signature.split("\n").length
    if (lines > 3 || signature.length > 120)
      out.signature = `Keep it to 3 lines and 120 characters (now ${lines} lines, ${signature.length} characters).`
  }
  if (id === "legal") need("legalName", "Enter your legal name.")
  if (id === "company") {
    need("registeredName", "Needed for the footer.")
    need("street", "Needed for the footer.")
    need("town", "Needed for the footer.")
    need("postcode", "Needed for the footer.")
  }
  if (id === "goals") {
    for (const key of ["first", "second", "third"]) {
      const text = value[key]?.trim() ?? ""
      if (text && cents(text) === null)
        out[key] = "Enter an amount, like 3,000."
    }
  }
  if (id === "schedule" && !ZONES.includes(value.timeZone ?? ""))
    out.timeZone = "Pick a time zone from the list."
  return out
}

function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

/** Settings' state: what the server has, what you changed, each section's
 *  save status. */
function useSettings(state: SettingsState) {
  const [saved, setSaved] = useState<Values>(() => startValues(state))
  const [drafts, setDrafts] = useState<Drafts>(() => startDrafts(state))
  const [status, setStatus] = useState<Partial<Record<SectionId, Status>>>({})
  const [errors, setErrors] = useState<Partial<Record<SectionId, Errors>>>(() =>
    state === "invalid" ? { identity: problems("identity", BAD_EDIT) } : {}
  )
  const [conflict, setConflict] = useState<SectionId | null>(
    state === "conflict" ? "identity" : null
  )

  const value = <K extends SectionId>(id: K): Values[K] =>
    (drafts[id] as Values[K] | undefined) ?? saved[id]
  const dirty = (id: SectionId) =>
    drafts[id] !== undefined && !same(drafts[id], saved[id])
  const set = <K extends SectionId>(id: K, next: Values[K]) => {
    setDrafts((all) => ({ ...all, [id]: next }))
    setStatus((all) => ({ ...all, [id]: "idle" }))
    // Errors already on screen follow the typing; none appear early.
    if (errors[id]) setErrors((all) => ({ ...all, [id]: problems(id, next) }))
  }
  const finish = (id: SectionId, next: Values[SectionId]) => {
    setSaved((all) => ({ ...all, [id]: next }))
    setDrafts((all) => ({ ...all, [id]: undefined }))
    setStatus((all) => ({ ...all, [id]: "saved" }))
    setTimeout(() => setStatus((all) => ({ ...all, [id]: "idle" })), 2400)
  }
  /** Returns false when the section can't be saved (errors on screen). */
  const save = (id: SectionId): boolean => {
    const next = value(id)
    const found = problems(id, next)
    setErrors((all) => ({ ...all, [id]: found }))
    if (Object.keys(found).length > 0) return false
    const kept = Array.isArray(next)
      ? (next as DraftOffer[]).filter((row) => !row.removed)
      : next
    setStatus((all) => ({ ...all, [id]: "saving" }))
    setTimeout(() => finish(id, kept), SAVE_MS)
    return true
  }
  const discard = (id: SectionId) => {
    setDrafts((all) => ({ ...all, [id]: undefined }))
    setErrors((all) => ({ ...all, [id]: undefined }))
  }
  const resolve = (keep: "theirs" | "mine") => {
    if (!conflict) return
    const next = keep === "theirs" ? THEIRS : value(conflict)
    setConflict(null)
    finish(conflict, next)
  }
  const anyDirty = SECTIONS.some((section) => dirty(section.id))
  return {
    saved,
    value,
    set,
    dirty,
    anyDirty,
    save,
    discard,
    status: (id: SectionId) => status[id] ?? "idle",
    errors: (id: SectionId) => errors[id] ?? {},
    conflict,
    resolve,
  }
}
type Store = ReturnType<typeof useSettings>

export function SettingsPage({
  model,
  state,
  onDirty,
}: {
  model: Model
  state: SettingsState
  onDirty: (dirty: boolean) => void
}) {
  const [phase, setPhase] = useState<"loading" | "error" | "ready">(
    state === "loading" ? "loading" : state === "error" ? "error" : "ready"
  )
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    if (retry === 0) return
    const timer = setTimeout(() => setPhase("ready"), LOAD_MS)
    return () => clearTimeout(timer)
  }, [retry])
  const offline = useOnline(state === "offline")
  const store = useSettings(state)
  const { anyDirty } = store
  useEffect(() => onDirty(anyDirty), [anyDirty, onDirty])

  if (phase === "loading")
    return (
      <Page>
        <Loading cards={4} />
      </Page>
    )
  if (phase === "error")
    return (
      <Page>
        <LoadFailed
          what="Settings"
          onRetry={() => {
            setPhase("loading")
            setRetry((count) => count + 1)
          }}
        />
      </Page>
    )
  const ctx = { store, offline }
  if (model === "drill") return <DrillIn ctx={ctx} start={state} />
  if (model === "cards") return <Cards ctx={ctx} start={state} />
  return <OnePage ctx={ctx} />
}

type Ctx = { store: Store; offline: boolean }

/** "3 of 6 set": only while something isn't. */
function Progress({ store }: { store: Store }) {
  const count = SECTIONS.filter((section) =>
    isSet(section.id, store.saved)
  ).length
  if (count === SECTIONS.length) return null
  return (
    <div className="s-block s-frost a-card a-progress">
      <p className="a-progress-line">
        <strong>
          {count} of {SECTIONS.length} set
        </strong>
      </p>
      <progress max={SECTIONS.length} value={count} aria-hidden="true" />
      <p className="t-meta">
        Other parts of Driftnet wait for the rest. Each one says why.
      </p>
    </div>
  )
}

function summary(id: SectionId, values: Values): string {
  if (!isSet(id, values)) return "Not set"
  if (id === "identity")
    return `${values.identity.publicName} · ${values.identity.brand}`
  if (id === "legal") return values.legal.legalName ?? ""
  if (id === "company")
    return `${values.company.registeredName} · ${values.company.town}`
  if (id === "offers") {
    const lows = values.offers
      .map((row) => cents(row.from))
      .filter((low): low is number => low !== null)
    const low = Math.min(...lows) / 100
    return `${values.offers.length} offers, from $${low.toLocaleString("en-US")}`
  }
  if (id === "goals")
    return `${["first", "second", "third"].map((key) => `$${values.goals[key]}`).join(" · ")} a month`
  return `${values.schedule.timeZone} · quiet ${values.schedule.quietStart} to ${values.schedule.quietEnd}`
}

// 1 Drill in.

/** States that start with the identity section open for editing. */
function opensOne(start: SettingsState): boolean {
  return (
    start === "editing" ||
    start === "invalid" ||
    start === "conflict" ||
    start === "leaving"
  )
}

function DrillIn({ ctx, start }: { ctx: Ctx; start: SettingsState }) {
  const { store } = ctx
  const [open, setOpen] = useState<SectionId | null>(
    opensOne(start) ? "identity" : null
  )
  const [asking, setAsking] = useState(false)
  const back = useRef<SectionId | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const moved = useRef(false)
  // Opening a section moves focus to its name in the bar (the frame does
  // that); closing it puts focus back on its row.
  useEffect(() => {
    if (!moved.current || open) return
    const id = back.current
    if (id)
      list.current
        ?.querySelector<HTMLElement>(`[data-section="${id}"]`)
        ?.focus()
  }, [open])
  const go = (next: SectionId | null) => {
    moved.current = true
    if (open) back.current = open
    setOpen(next)
  }
  const leave = () => {
    if (open && store.dirty(open)) setAsking(true)
    else go(null)
  }
  // "← Identity" in the bar; its arrow asks first if there are changes.
  useSubPage(open ? sectionOf(open).title : null, "Settings", leave)
  const preview = <Preview store={store} />
  if (open) {
    const section = sectionOf(open)
    return (
      <Page aside={preview}>
        <section
          className="s-block s-frost a-card"
          aria-label={section.title}
          id={`a-${open}`}
        >
          <SectionForm id={open} ctx={ctx} />
        </section>
        <Dialog
          open={asking}
          title="Leave without saving?"
          onClose={() => setAsking(false)}
        >
          <p className="t-body">
            Your changes to {section.title} aren&rsquo;t saved yet.
          </p>
          <div className="a-dialog-actions">
            <button
              type="button"
              className="s-btn s-btn-quiet"
              onClick={() => {
                store.discard(open)
                setAsking(false)
                go(null)
              }}
            >
              Discard changes
            </button>
            <button
              type="button"
              className="s-btn s-btn-main"
              onClick={() => setAsking(false)}
            >
              Keep editing
            </button>
          </div>
        </Dialog>
      </Page>
    )
  }
  return (
    <Page aside={preview}>
      <Progress store={store} />
      <div ref={list} className="s-block s-frost a-card f-list">
        <h2 className="s-vh">Sections</h2>
        <ul>
          {SECTIONS.map((section) => {
            const set = isSet(section.id, store.saved)
            const saved = store.status(section.id) === "saved"
            return (
              <li key={section.id}>
                <button
                  type="button"
                  className="f-row"
                  data-section={section.id}
                  onClick={() => go(section.id)}
                >
                  <span className="f-row-text">
                    <span className="f-row-label">{section.title}</span>
                    <span className="t-meta f-row-hint">
                      {set ? summary(section.id, store.saved) : section.purpose}
                    </span>
                  </span>
                  {set ? null : <Badge variant="outline">Not set</Badge>}
                  {saved ? <span className="s-vh">, saved</span> : null}
                  <span className="f-row-go" aria-hidden="true">
                    <UiIcon name="chevron" size={20} />
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
    </Page>
  )
}

// 2 Cards.

function Cards({ ctx, start }: { ctx: Ctx; start: SettingsState }) {
  const { store } = ctx
  const wide = useWide()
  // "leaving" shows the route's leave dialog over the cards instead.
  const startOpen = opensOne(start) && start !== "leaving"
  const [editing, setEditing] = useState<SectionId | null>(
    startOpen ? "identity" : null
  )
  const [sheetOpen, setSheetOpen] = useState(startOpen)
  const wall = useWall()
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (editing && wide)
      panel.current?.querySelector<HTMLElement>("h2")?.focus()
  }, [editing, wide])
  const edit = (id: SectionId) => {
    setEditing(id)
    if (!wide) setSheetOpen(true)
  }
  const closePanel = () => {
    const id = editing
    setEditing(null)
    if (id) document.querySelector<HTMLElement>(`[data-edit="${id}"]`)?.focus()
  }
  const aside = (
    <>
      {editing && wide ? (
        <div ref={panel}>
          <Card
            id="a-panel"
            title={`Edit ${sectionOf(editing).title.toLowerCase()}`}
            aside={
              <button
                type="button"
                className="s-round s-btn-quiet a-close"
                aria-label="Close"
                onClick={closePanel}
              >
                <ActionIcon name="close" />
              </button>
            }
          >
            <SectionForm id={editing} ctx={ctx} onSaved={closePanel} />
          </Card>
        </div>
      ) : null}
      <Preview store={store} />
    </>
  )
  return (
    <Page aside={aside}>
      <Progress store={store} />
      {SECTIONS.map((section) => {
        const set = isSet(section.id, store.saved)
        const changed = store.dirty(section.id)
        return (
          <Card
            key={section.id}
            id={`a-${section.id}`}
            title={section.title}
            aside={<SavedMark status={store.status(section.id)} />}
          >
            {set ? (
              <ReadOnly id={section.id} values={store.saved} />
            ) : (
              <p className="t-body">{section.purpose}</p>
            )}
            {changed ? <Note icon="clock">Changes not saved yet.</Note> : null}
            <div className="a-actions">
              <button
                type="button"
                className={`s-btn ${set ? "s-btn-quiet" : "s-btn-main"}`}
                data-edit={section.id}
                aria-label={`${set ? "Edit" : "Set up"} ${section.title.toLowerCase()}`}
                onClick={() => edit(section.id)}
              >
                {set ? (
                  <>
                    <ActionIcon name="pencil" />
                    Edit
                  </>
                ) : (
                  "Set up"
                )}
              </button>
            </div>
          </Card>
        )
      })}
      {wide ? null : (
        <Drawer open={sheetOpen} onOpenChange={setSheetOpen} showSwipeHandle>
          <DrawerKeyboard>
            <DrawerContent
              container={wall}
              className="s-sheet sheet-b s-frost a-sheet"
            >
              {editing ? (
                <div className="s-sheet-in">
                  <header className="s-sheet-head">
                    <div className="s-sheet-title">
                      <DrawerTitle className="t-head">
                        Edit {sectionOf(editing).title.toLowerCase()}
                      </DrawerTitle>
                    </div>
                    <DrawerClose
                      className="s-round s-btn-quiet"
                      aria-label="Close"
                    >
                      <ActionIcon name="close" />
                    </DrawerClose>
                  </header>
                  <SectionForm
                    id={editing}
                    ctx={ctx}
                    onSaved={() => setSheetOpen(false)}
                  />
                </div>
              ) : null}
            </DrawerContent>
          </DrawerKeyboard>
        </Drawer>
      )}
    </Page>
  )
}

/** The Drawer portals into the wallpaper's root, where the theme lives. */
function useWall() {
  const wall = useRef<HTMLElement | null>(null)
  useEffect(() => {
    wall.current = document.querySelector<HTMLElement>(".f-frame")
  }, [])
  return wall
}

function ReadOnly({ id, values }: { id: SectionId; values: Values }) {
  if (id === "offers")
    return (
      <ul className="a-offers-read">
        {values.offers.map((row) => (
          <li key={row.id}>
            <span className="a-strong">{row.name}</span>
            <span className="t-meta">
              ${row.from} to ${row.to} · {days(row)}
            </span>
          </li>
        ))}
      </ul>
    )
  const section = sectionOf(id)
  const fields = values[id] as Fields
  return (
    <dl className="a-read">
      {section.fields.map((field) => (
        <div key={field.key}>
          <dt className="t-meta">{field.label}</dt>
          <dd>{shown(field, fields[field.key] ?? "")}</dd>
        </div>
      ))}
    </dl>
  )
}
function shown(field: FieldSpec, text: string): string {
  if (field.type === "switch") return text ? "On" : "Off"
  if (field.type === "money") return text ? `$${text} a month` : "Not set"
  return text || "Not set"
}
function days(row: OfferRow): string {
  if (row.fromDays === row.toDays)
    return `${row.fromDays} ${row.fromDays === "1" ? "day" : "days"}`
  return `${row.fromDays} to ${row.toDays} days`
}

// 3 One page.

function OnePage({ ctx }: { ctx: Ctx }) {
  const { store } = ctx
  const jump = (
    <nav className="a-jump" aria-label="Sections">
      <h2 className="t-meta a-jump-head">On this page</h2>
      <ul>
        {SECTIONS.map((section) => (
          <li key={section.id}>
            <a href={`#a-${section.id}`} className="a-chip">
              {section.title}
              {store.dirty(section.id) ? (
                <span className="a-dot">
                  <span className="s-vh">, changed</span>
                </span>
              ) : null}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  )
  return (
    <Page
      aside={
        <>
          {jump}
          <Preview store={store} />
        </>
      }
    >
      <div className="a-phone-only">{jump}</div>
      <Progress store={store} />
      {SECTIONS.map((section) => (
        <Card
          key={section.id}
          id={`a-${section.id}`}
          title={section.title}
          aside={<SavedMark status={store.status(section.id)} />}
        >
          {isSet(section.id, store.saved) ? null : (
            <p className="t-body">{section.purpose}</p>
          )}
          <SectionForm id={section.id} ctx={ctx} />
        </Card>
      ))}
    </Page>
  )
}

// The form for one section, shared by all three.

function SectionForm({
  id,
  ctx,
  onSaved,
}: {
  id: SectionId
  ctx: Ctx
  onSaved?: () => void
}) {
  const { store, offline } = ctx
  const form = useRef<HTMLFormElement>(null)
  const status = store.status(id)
  const dirty = store.dirty(id)
  const wasSaving = useRef(false)
  useEffect(() => {
    if (status === "saving") wasSaving.current = true
    if (status === "saved" && wasSaving.current) {
      wasSaving.current = false
      onSaved?.()
    }
  }, [status, onSaved])
  const submit = () => {
    if (offline || status === "saving") return
    if (!store.save(id))
      requestAnimationFrame(() =>
        form.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus()
      )
  }
  const netId = `a-net-${id}`
  return (
    <form
      ref={form}
      className="a-form"
      method="post"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      {store.conflict === id ? <Conflict store={store} /> : null}
      {id === "offers" ? (
        <OffersEditor store={store} />
      ) : (
        <Fieldset id={id} store={store} />
      )}
      {id === "identity" || id === "company" || id === "legal" ? (
        <details className="a-fold a-phone-only">
          <summary>Preview</summary>
          <PreviewBody values={previewValues(store)} />
        </details>
      ) : null}
      {(dirty || status !== "idle") && store.conflict !== id ? (
        <div className="a-savebar">
          {status === "saved" && !dirty ? (
            <SavedMark status="saved" />
          ) : (
            <>
              <button
                type="submit"
                className="s-btn s-btn-main"
                aria-disabled={
                  offline || status === "saving" ? true : undefined
                }
                aria-describedby={offline ? netId : undefined}
              >
                {status === "saving" ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                className="s-btn s-btn-quiet"
                onClick={() => store.discard(id)}
              >
                Discard
              </button>
            </>
          )}
          {offline ? (
            <p className="t-meta a-full" id={netId}>
              Saving needs a connection. Your changes stay here until
              you&rsquo;re back online.
            </p>
          ) : null}
        </div>
      ) : null}
    </form>
  )
}

function SavedMark({ status }: { status: Status }) {
  return (
    <output
      className="a-saved"
      data-shown={status === "saved" ? "" : undefined}
    >
      {status === "saved" ? (
        <>
          <UiIcon name="check" size={18} />
          Saved
        </>
      ) : null}
    </output>
  )
}

function Fieldset({ id, store }: { id: SectionId; store: Store }) {
  const section = sectionOf(id)
  const fields = store.value(id) as Fields
  const errors = store.errors(id)
  const change = (key: string, text: string) =>
    store.set(id, { ...fields, [key]: text })
  return (
    <>
      {section.fields.map((field) =>
        field.type === "switch" ? (
          <Toggle
            key={field.key}
            label={field.label}
            hint={field.hint}
            checked={fields[field.key] === "yes"}
            onChange={(on) => change(field.key, on ? "yes" : "")}
          />
        ) : (
          <Field
            key={field.key}
            label={field.label}
            error={errors[field.key]}
            hint={field.hint}
          >
            {(props) => (
              <Input
                field={field}
                value={fields[field.key] ?? ""}
                onChange={(text) => change(field.key, text)}
                props={props}
              />
            )}
          </Field>
        )
      )}
      {id === "schedule" ? <ScheduleNotes fields={fields} /> : null}
      {id === "legal" ? (
        <Note icon="lock">
          Only in proposals, contracts and invoices. Never on public pages.
        </Note>
      ) : null}
    </>
  )
}

function Input({
  field,
  value,
  onChange,
  props,
}: {
  field: FieldSpec
  value: string
  onChange: (text: string) => void
  props: Parameters<Parameters<typeof Field>[0]["children"]>[0]
}) {
  if (field.type === "multiline")
    return (
      <textarea
        {...props}
        name={field.key}
        rows={3}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    )
  if (field.type === "zone")
    return (
      <>
        <input
          {...props}
          name={field.key}
          list="a-zones"
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <datalist id="a-zones">
          {ZONES.map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </datalist>
      </>
    )
  return (
    <input
      {...props}
      name={field.key}
      type={
        field.type === "url" ? "url" : field.type === "time" ? "time" : "text"
      }
      inputMode={field.type === "money" ? "decimal" : undefined}
      autoComplete={field.autoComplete ?? "off"}
      spellCheck={field.type === "url" ? false : undefined}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  )
}

function minutes(time: string): number {
  const [hours = 0, mins = 0] = time.split(":").map(Number)
  return hours * 60 + mins
}
/** Quiet hours may cross midnight; is a minute of the day inside them? */
function inQuiet(minute: number, start: number, end: number): boolean {
  if (start === end) return false
  return start < end
    ? minute >= start && minute < end
    : minute >= start || minute < end
}
function ScheduleNotes({ fields }: { fields: Fields }) {
  const quietStart = minutes(fields.quietStart ?? "")
  const quietEnd = minutes(fields.quietEnd ?? "")
  const sendStart = minutes(fields.sendStart ?? "")
  const sendEnd = minutes(fields.sendEnd ?? "")
  const overnight = quietEnd < quietStart
  let overlaps = false
  for (let at = sendStart; at < sendEnd; at += 15)
    if (inQuiet(at, quietStart, quietEnd)) overlaps = true
  return (
    <>
      <Note icon="clock">
        Quiet {fields.quietStart} to {fields.quietEnd}
        {overnight ? ", overnight" : ""}. Sending {fields.sendStart} to{" "}
        {fields.sendEnd}.
      </Note>
      {overlaps ? (
        <Note icon="error" tone="warn">
          The send window overlaps quiet hours. Emails still go out then;
          notifications wait.
        </Note>
      ) : null}
    </>
  )
}

function OffersEditor({ store }: { store: Store }) {
  const rows = store.value("offers") as DraftOffer[]
  const errors = store.errors("offers")
  const [said, setSaid] = useState("")
  const list = useRef<HTMLUListElement>(null)
  const added = useRef<string | null>(null)
  useEffect(() => {
    const id = added.current
    if (!id) return
    added.current = null
    list.current
      ?.querySelector<HTMLInputElement>(`[data-row="${id}"] input`)
      ?.focus()
  })
  const put = (next: DraftOffer[]) => store.set("offers", next)
  const patch = (id: string, change: Partial<DraftOffer>) =>
    put(rows.map((row) => (row.id === id ? { ...row, ...change } : row)))
  const move = (index: number, by: -1 | 1) => {
    const next = [...rows]
    const [row] = next.splice(index, 1)
    if (!row) return
    next.splice(index + by, 0, row)
    put(next)
    setSaid(`${row.name || "Offer"} moved ${by < 0 ? "up" : "down"}.`)
  }
  const live = rows.filter((row) => !row.removed)
  return (
    <>
      {live.length === 0 && rows.length === 0 ? (
        <p className="t-body">
          No offers yet. Drafts can&rsquo;t name a price until there is one.
        </p>
      ) : null}
      <ul className="a-offers" ref={list}>
        {rows.map((row, index) =>
          row.removed ? (
            <li key={row.id} className="a-removed" data-row={row.id}>
              <span>{row.name || "New offer"} removed.</span>
              <button
                type="button"
                className="a-link"
                aria-label={`Undo, keep ${row.name || "the new offer"}`}
                onClick={() => {
                  patch(row.id, { removed: false })
                  setSaid(`${row.name || "Offer"} is back.`)
                }}
              >
                Undo
              </button>
            </li>
          ) : (
            <li key={row.id} className="a-offer" data-row={row.id}>
              <fieldset className="a-offer-set">
                <legend className="s-vh">{row.name || "New offer"}</legend>
                <Field label="Name" error={errors[`${row.id}.name`]}>
                  {(props) => (
                    <input
                      {...props}
                      value={row.name}
                      autoComplete="off"
                      onChange={(event) =>
                        patch(row.id, { name: event.target.value })
                      }
                    />
                  )}
                </Field>
                <div className="a-pair">
                  <MoneyField
                    label="From ($)"
                    value={row.from}
                    error={errors[`${row.id}.from`]}
                    onChange={(text) => patch(row.id, { from: text })}
                  />
                  <MoneyField
                    label="To ($)"
                    value={row.to}
                    error={errors[`${row.id}.to`]}
                    onChange={(text) => patch(row.id, { to: text })}
                  />
                  <MoneyField
                    label="Days, from"
                    value={row.fromDays}
                    error={errors[`${row.id}.fromDays`]}
                    numeric
                    onChange={(text) => patch(row.id, { fromDays: text })}
                  />
                  <MoneyField
                    label="Days, to"
                    value={row.toDays}
                    error={errors[`${row.id}.toDays`]}
                    numeric
                    onChange={(text) => patch(row.id, { toDays: text })}
                  />
                </div>
                <div className="a-offer-tools">
                  <button
                    type="button"
                    className="s-round s-btn-quiet"
                    aria-label={`Move ${row.name || "offer"} up`}
                    aria-disabled={index === 0 ? true : undefined}
                    onClick={() => {
                      if (index > 0) move(index, -1)
                    }}
                  >
                    <UiIcon name="up" size={20} />
                  </button>
                  <button
                    type="button"
                    className="s-round s-btn-quiet"
                    aria-label={`Move ${row.name || "offer"} down`}
                    aria-disabled={index === rows.length - 1 ? true : undefined}
                    onClick={() => {
                      if (index < rows.length - 1) move(index, 1)
                    }}
                  >
                    <UiIcon name="down" size={20} />
                  </button>
                  <button
                    type="button"
                    className="s-btn s-btn-quiet a-remove"
                    aria-label={`Remove ${row.name || "the new offer"}`}
                    onClick={() => {
                      patch(row.id, { removed: true })
                      setSaid(
                        `${row.name || "Offer"} removed. Undo is in its place.`
                      )
                      requestAnimationFrame(() =>
                        list.current
                          ?.querySelector<HTMLElement>(
                            `[data-row="${row.id}"] button`
                          )
                          ?.focus()
                      )
                    }}
                  >
                    <UiIcon name="trash" size={20} />
                    Remove
                  </button>
                </div>
              </fieldset>
            </li>
          )
        )}
      </ul>
      <button
        type="button"
        className="s-btn s-btn-quiet a-add"
        onClick={() => {
          const id = `new-${rows.length + 1}-${Math.round(performance.now())}`
          added.current = id
          put([
            ...rows,
            { id, name: "", from: "", to: "", fromDays: "", toDays: "" },
          ])
        }}
      >
        <ActionIcon name="plus" />
        Add an offer
      </button>
      <output className="s-vh">{said}</output>
    </>
  )
}

function MoneyField({
  label,
  value,
  error,
  numeric = false,
  onChange,
}: {
  label: string
  value: string
  error?: string
  numeric?: boolean
  onChange: (text: string) => void
}) {
  return (
    <Field label={label} error={error}>
      {(props) => (
        <input
          {...props}
          inputMode={numeric ? "numeric" : "decimal"}
          autoComplete="off"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  )
}

/** CONFLICT: the section changed on another device since you loaded it. */
function Conflict({ store }: { store: Store }) {
  const mine = store.value("identity")
  const keys = sectionOf("identity").fields.filter(
    (field) => (THEIRS[field.key] ?? "") !== (mine[field.key] ?? "")
  )
  return (
    <div className="a-conflict">
      <Note icon="devices" tone="warn">
        <span>This section changed on another device.</span> Pick which to keep.
      </Note>
      <table className="a-diff">
        <thead>
          <tr>
            <th scope="col">
              <span className="s-vh">Field</span>
            </th>
            <th scope="col">Other device</th>
            <th scope="col">Yours</th>
          </tr>
        </thead>
        <tbody>
          {keys.map((field) => (
            <tr key={field.key}>
              <th scope="row">{field.label}</th>
              <td>{THEIRS[field.key]}</td>
              <td>{mine[field.key]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="a-actions">
        <button
          type="button"
          className="s-btn s-btn-quiet"
          onClick={() => store.resolve("theirs")}
        >
          Use theirs
        </button>
        <button
          type="button"
          className="s-btn s-btn-main"
          onClick={() => store.resolve("mine")}
        >
          Keep mine
        </button>
      </div>
    </div>
  )
}

// The live preview: what a lead and a proof page's visitor see.

function previewValues(store: Store) {
  return {
    identity: store.value("identity"),
    company: store.value("company"),
  }
}

function Preview({ store }: { store: Store }) {
  return (
    <section
      className="s-block s-frost a-card a-preview"
      aria-labelledby="a-preview-h"
    >
      <h2 className="t-head" id="a-preview-h">
        Preview
      </h2>
      <PreviewBody values={previewValues(store)} />
    </section>
  )
}

function PreviewBody({
  values,
}: {
  values: { identity: Fields; company: Fields }
}): ReactNode {
  const { identity, company } = values
  const signature = (identity.signature ?? "").split("\n").filter(Boolean)
  const address = [company.street, company.town, company.postcode]
    .filter(Boolean)
    .join(", ")
  const footer = [company.registeredName, address].filter(Boolean).join(" · ")
  return (
    <div className="a-preview-body">
      <p className="t-meta">The end of every email</p>
      <div className="a-mail">
        {signature.length ? (
          signature.map((line) => <p key={line}>{line}</p>)
        ) : (
          <p className="a-missing">No signature yet</p>
        )}
        <p className="a-mail-foot">
          {company.teamLine || (
            <span className="a-missing">No team line yet</span>
          )}
          {company.isPastClient ? " Also a past client." : ""}
        </p>
        <p className="a-mail-foot">
          {footer || <span className="a-missing">No postal address yet</span>}
        </p>
      </div>
      <p className="t-meta">The foot of a proof page</p>
      <div className="a-mail">
        <p>
          {identity.brand || "Brand"} ·{" "}
          {(identity.portfolioUrl ?? "").replace(/^https?:\/\//, "") ||
            "portfolio"}
        </p>
        <p className="a-mail-foot">{company.teamLine}</p>
      </div>
      <Note icon="lock">Your legal name never appears in either.</Note>
    </div>
  )
}
