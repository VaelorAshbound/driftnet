// DN-12 run 3: Sign-in and devices (shared by every variant). Better Auth's
// own endpoints feed it: listSessions/revokeSession (C1 session.list and
// session.revoke), passkey list/add/update/delete, changePassword,
// twoFactor.generateBackupCodes, changeEmail. A sensitive action on an old
// sign-in asks for the passkey first (SESSION_NOT_FRESH).
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react"
import {
  CODES_TOTAL,
  EMAIL,
  NEW_CODES,
  PASSKEYS,
  SESSIONS,
  type Passkey,
  type Session,
} from "./account-data"
import {
  Card,
  Dialog,
  Field,
  LoadFailed,
  Loading,
  Note,
  Page,
  PasskeyWait,
  SAVE_MS,
  useOnline,
  type InputProps,
} from "./account-ui"
import { ActionIcon, UiIcon } from "./icons"
import { Badge } from "./parts"
import { LOAD_MS } from "./stage"

export type DevicesState =
  | "ready"
  | "loading"
  | "alone"
  | "stale"
  | "codes"
  | "lowcodes"
  | "emailpending"
  | "wrongpassword"
  | "offline"
  | "error"

const NET = "a-dev-net"

function formText(data: FormData, key: string): string {
  const value = data.get(key)
  return typeof value === "string" ? value : ""
}

export function DevicesPage({
  state,
  onSignOutHere,
}: {
  state: DevicesState
  onSignOutHere: () => void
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

  // Confirm it's you: an old sign-in asks for the passkey before a
  // sensitive action, then runs it.
  const [fresh, setFresh] = useState(state !== "stale")
  const [asking, setAsking] = useState(false)
  const next = useRef<(() => void) | null>(null)
  const sensitive = (action: () => void) => {
    if (fresh) {
      action()
      return
    }
    next.current = action
    setAsking(true)
  }
  const confirmed = () => {
    setAsking(false)
    setFresh(true)
    const action = next.current
    next.current = null
    action?.()
  }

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
          what="Sign-in and devices"
          onRetry={() => {
            setPhase("loading")
            setRetry((count) => count + 1)
          }}
        />
      </Page>
    )
  const off = offline ? NET : undefined
  return (
    <Page>
      {offline ? (
        <Note id={NET} icon="offline">
          Changes here need a connection. What you see was loaded at 14:05.
        </Note>
      ) : null}
      <SessionsCard
        start={state}
        off={off}
        sensitive={sensitive}
        onSignOutHere={onSignOutHere}
      />
      <PasskeysCard off={off} sensitive={sensitive} />
      <PasswordCard start={state} off={off} />
      <CodesCard start={state} off={off} sensitive={sensitive} />
      <EmailCard start={state} off={off} sensitive={sensitive} />
      <PasskeyWait
        open={asking}
        title="Confirm it’s you"
        text="You signed in a while ago. Use your fingerprint or screen lock to go on. Nothing changes if you cancel."
        onDone={confirmed}
        onCancel={() => {
          next.current = null
          setAsking(false)
        }}
      />
    </Page>
  )
}

type Sensitive = (action: () => void) => void

/** A button that is off for a stated reason (offline). */
function Act({
  off,
  className = "s-btn s-btn-quiet",
  label,
  onClick,
  children,
}: {
  off?: string
  className?: string
  label?: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      aria-disabled={off ? true : undefined}
      aria-describedby={off}
      onClick={off ? undefined : onClick}
    >
      {children}
    </button>
  )
}

function SessionsCard({
  start,
  off,
  sensitive,
  onSignOutHere,
}: {
  start: DevicesState
  off?: string
  sensitive: Sensitive
  onSignOutHere: () => void
}) {
  const here = SESSIONS.find((session) => session.current)
  const others = start === "alone" ? [] : SESSIONS.filter((s) => !s.current)
  const [ended, setEnded] = useState<Record<string, "out" | "gone">>({})
  const [said, setSaid] = useState("")
  const list = useRef<HTMLUListElement>(null)
  const signOut = (session: Session) => {
    setEnded((all) => ({ ...all, [session.id]: session.gone ? "gone" : "out" }))
    setSaid(
      session.gone
        ? `${session.device} was already signed out.`
        : `${session.device} is signed out.`
    )
    // The button goes; focus stays in the list, on that row.
    requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-row="${session.id}"]`)
        ?.focus()
    )
  }
  const live = others.filter((session) => !ended[session.id])
  const signOutOthers = () =>
    sensitive(() => {
      setEnded((all) => {
        const next = { ...all }
        for (const session of live)
          next[session.id] = session.gone ? "gone" : "out"
        return next
      })
      setSaid("Every other device is signed out.")
    })
  // The "stale" state starts as if you had just tapped Sign out all other
  // devices on an old sign-in: Confirm it's you comes first.
  const asked = useRef(false)
  useEffect(() => {
    if (start !== "stale" || asked.current) return
    asked.current = true
    signOutOthers()
  })
  return (
    <Card id="a-sessions" title="Signed-in devices">
      {here ? (
        <div className="a-device a-here">
          <span className="a-device-icon" aria-hidden="true">
            <UiIcon name="devices" />
          </span>
          <span className="a-device-text">
            <span className="a-strong">
              {here.device} · {here.browser}
            </span>
            <span className="t-meta">This device · {here.seen}</span>
          </span>
          <Act off={off} onClick={onSignOutHere} label="Sign out this device">
            Sign out
          </Act>
        </div>
      ) : null}
      {others.length === 0 ? (
        <p className="t-body">Only this device is signed in.</p>
      ) : (
        <ul className="a-rows" ref={list}>
          {others.map((session) => {
            const end = ended[session.id]
            return (
              <li key={session.id} className="a-device">
                <span className="a-device-icon" aria-hidden="true">
                  <UiIcon name="devices" />
                </span>
                <span className="a-device-text">
                  <span className="a-strong">
                    {session.device} · {session.browser}
                  </span>
                  <span className="t-meta">{session.seen}</span>
                </span>
                {end ? (
                  <span
                    className="t-meta a-ended"
                    data-row={session.id}
                    tabIndex={-1}
                  >
                    {end === "gone" ? "Was already signed out" : "Signed out"}
                  </span>
                ) : (
                  <Act
                    off={off}
                    label={`Sign out ${session.device}`}
                    onClick={() => signOut(session)}
                  >
                    Sign out
                  </Act>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {live.length > 1 ? (
        <Act
          off={off}
          className="s-btn s-btn-quiet a-wide"
          onClick={signOutOthers}
        >
          Sign out all other devices
        </Act>
      ) : null}
      <output className="s-vh">{said}</output>
    </Card>
  )
}

function PasskeysCard({
  off,
  sensitive,
}: {
  off?: string
  sensitive: Sensitive
}) {
  const [keys, setKeys] = useState<Passkey[]>(PASSKEYS)
  const [adding, setAdding] = useState(false)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Passkey | null>(null)
  const [said, setSaid] = useState("")
  const list = useRef<HTMLUListElement>(null)
  // Where focus goes after the next render. An effect here runs after the
  // child dialog's own effects, so a closing dialog handing focus back to
  // its trigger can't win the race.
  const focusNext = useRef<string | null>(null)
  useEffect(() => {
    const target = focusNext.current
    if (!target) return
    focusNext.current = null
    list.current?.querySelector<HTMLElement>(target)?.focus()
  })
  const focusRow = (id: string, what: "input" | "button") => {
    focusNext.current = `[data-row="${id}"] ${what}`
  }
  const added = () => {
    setAdding(false)
    const id = `p${keys.length + 1}`
    setKeys((all) => [
      ...all,
      { id, name: "New passkey", added: "Added today", used: "Not used yet" },
    ])
    setSaid("Passkey added. Give it a name you’ll recognise.")
    setRenaming(id)
    focusRow(id, "input")
  }
  const last = keys.length === 1
  return (
    <Card id="a-passkeys" title="Passkeys">
      <p className="t-body">
        Your fingerprint or screen lock signs you in. Each device keeps its own.
      </p>
      {keys.length === 0 ? (
        <Note icon="key" tone="warn">
          No passkeys. You sign in with your password and a code.
        </Note>
      ) : (
        <ul className="a-rows" ref={list}>
          {keys.map((key) => (
            <li key={key.id} className="a-device" data-row={key.id}>
              <span className="a-device-icon" aria-hidden="true">
                <UiIcon name="fingerprint" />
              </span>
              {renaming === key.id ? (
                <Rename
                  name={key.name}
                  onSave={(name) => {
                    setKeys((all) =>
                      all.map((item) =>
                        item.id === key.id ? { ...item, name } : item
                      )
                    )
                    setRenaming(null)
                    setSaid(`Renamed to ${name}.`)
                    focusRow(key.id, "button")
                  }}
                  onCancel={() => {
                    setRenaming(null)
                    focusRow(key.id, "button")
                  }}
                />
              ) : (
                <>
                  <span className="a-device-text">
                    <span className="a-strong">{key.name}</span>
                    <span className="t-meta">
                      {key.added} · {key.used}
                    </span>
                  </span>
                  <span className="a-row-tools">
                    <Act
                      off={off}
                      className="s-round s-btn-quiet"
                      label={`Rename ${key.name}`}
                      onClick={() => {
                        setRenaming(key.id)
                        focusRow(key.id, "input")
                      }}
                    >
                      <ActionIcon name="pencil" />
                    </Act>
                    <Act
                      off={off}
                      className="s-round s-btn-quiet"
                      label={`Remove ${key.name}`}
                      onClick={() => sensitive(() => setRemoving(key))}
                    >
                      <UiIcon name="trash" size={20} />
                    </Act>
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <Act
        off={off}
        className="s-btn s-btn-quiet a-wide"
        onClick={() => setAdding(true)}
      >
        <ActionIcon name="plus" />
        Add a passkey on this device
      </Act>
      <output className="s-vh">{said}</output>
      <PasskeyWait
        open={adding}
        title="Add a passkey"
        text="Use your fingerprint or screen lock to make a passkey for this device."
        onDone={added}
        onCancel={() => setAdding(false)}
      />
      <Dialog
        open={removing !== null}
        title={`Remove ${removing?.name ?? "this passkey"}?`}
        onClose={() => setRemoving(null)}
      >
        <p className="t-body">
          {last
            ? "This is your last passkey. You’ll sign in with your password and a code everywhere."
            : "On that device you’ll sign in with your password and a code, until you add a new passkey there."}
        </p>
        <div className="a-dialog-actions">
          <button
            type="button"
            className="s-btn s-btn-quiet"
            onClick={() => setRemoving(null)}
          >
            Keep it
          </button>
          <button
            type="button"
            className="s-btn s-btn-main a-danger"
            onClick={() => {
              const gone = removing
              setRemoving(null)
              if (!gone) return
              setKeys((all) => all.filter((item) => item.id !== gone.id))
              setSaid(`${gone.name} removed.`)
            }}
          >
            Remove passkey
          </button>
        </div>
      </Dialog>
    </Card>
  )
}

function Rename({
  name,
  onSave,
  onCancel,
}: {
  name: string
  onSave: (name: string) => void
  onCancel: () => void
}) {
  const [text, setText] = useState(name)
  const [error, setError] = useState<string | undefined>()
  return (
    <form
      className="a-rename"
      onSubmit={(event) => {
        event.preventDefault()
        if (!text.trim()) {
          setError("Give it a name.")
          return
        }
        onSave(text.trim())
      }}
    >
      <Field label="Passkey name" error={error}>
        {(props) => (
          <input
            {...props}
            value={text}
            autoComplete="off"
            onChange={(event) => setText(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") onCancel()
            }}
          />
        )}
      </Field>
      <div className="a-actions">
        <button type="submit" className="s-btn s-btn-main">
          Save
        </button>
        <button type="button" className="s-btn s-btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

function PasswordCard({ start, off }: { start: DevicesState; off?: string }) {
  const [errors, setErrors] = useState<{ current?: string; next?: string }>(
    start === "wrongpassword"
      ? { current: "That isn’t your current password." }
      : {}
  )
  const [saving, setSaving] = useState(false)
  const [done, setDone] = useState<"" | "kept" | "out">("")
  const form = useRef<HTMLFormElement>(null)
  const current = useRef<HTMLInputElement>(null)
  return (
    <Card id="a-password" title="Password">
      {done ? (
        <Note icon="check">
          {done === "out"
            ? "Password changed. Your other devices are signed out."
            : "Password changed."}
        </Note>
      ) : null}
      <form
        ref={form}
        className="a-form"
        method="post"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (off || saving) return
          const data = new FormData(event.currentTarget)
          const was = formText(data, "current")
          const now = formText(data, "password")
          const found: { current?: string; next?: string } = {}
          if (!was) found.current = "Enter your current password."
          else if (was === "wrong")
            found.current = "That isn’t your current password."
          if (now.length < 12) found.next = "Use at least 12 characters."
          setErrors(found)
          if (found.current || found.next) {
            requestAnimationFrame(() =>
              form.current
                ?.querySelector<HTMLElement>('[aria-invalid="true"]')
                ?.focus()
            )
            return
          }
          setSaving(true)
          const out = data.get("others") === "on"
          setTimeout(() => {
            setSaving(false)
            setDone(out ? "out" : "kept")
            form.current?.reset()
          }, SAVE_MS)
        }}
      >
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={EMAIL}
          readOnly
          hidden
        />
        <Field label="Current password" error={errors.current}>
          {(props) => (
            <Secret
              ref={current}
              name="current"
              autoComplete="current-password"
              props={props}
            />
          )}
        </Field>
        <Field
          label="New password"
          error={errors.next}
          hint="At least 12 characters. A passphrase works well."
        >
          {(props) => (
            <Secret name="password" autoComplete="new-password" props={props} />
          )}
        </Field>
        <label className="a-check">
          <input type="checkbox" name="others" defaultChecked />
          <span>Sign out my other devices</span>
        </label>
        <div className="a-actions">
          <button
            type="submit"
            className="s-btn s-btn-main"
            aria-disabled={off || saving ? true : undefined}
            aria-describedby={off}
          >
            {saving ? "Changing…" : "Change password"}
          </button>
        </div>
      </form>
    </Card>
  )
}

function Secret({
  ref,
  name,
  autoComplete,
  props,
}: {
  ref?: Ref<HTMLInputElement>
  name: string
  autoComplete: "current-password" | "new-password"
  props: InputProps
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="a-secret">
      <input
        {...props}
        ref={ref}
        name={name}
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
      />
      <button
        type="button"
        className="a-eye"
        aria-label="Show password"
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
      >
        <UiIcon name={shown ? "eyeOff" : "eye"} size={22} />
      </button>
    </div>
  )
}

function CodesCard({
  start,
  off,
  sensitive,
}: {
  start: DevicesState
  off?: string
  sensitive: Sensitive
}) {
  const [left, setLeft] = useState(start === "lowcodes" ? 2 : 7)
  const [showing, setShowing] = useState(start === "codes")
  const [asking, setAsking] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [copied, setCopied] = useState("")
  const heading = useRef<HTMLDivElement>(null)
  const text = NEW_CODES.join("\n")
  // Focus the new codes when they appear, not when a page opens on them.
  const shownAtStart = useRef(showing)
  useEffect(() => {
    if (!showing) {
      shownAtStart.current = false
      return
    }
    if (!shownAtStart.current)
      heading.current?.querySelector<HTMLElement>("p")?.focus()
  }, [showing])
  return (
    <Card
      id="a-codes"
      title="Two-factor"
      aside={<Badge variant="secondary">On</Badge>}
    >
      <p className="t-body">
        Needed whenever you sign in with your password. Passkeys don&rsquo;t
        need it.
      </p>
      {showing ? (
        <div className="a-codes" ref={heading}>
          <p className="a-strong" tabIndex={-1}>
            Your new backup codes. Each works once.
          </p>
          <p className="t-meta">
            Save them somewhere safe now: they won&rsquo;t be shown again. Your
            old codes no longer work.
          </p>
          <ol className="a-code-list">
            {NEW_CODES.map((code) => (
              <li key={code}>{code}</li>
            ))}
          </ol>
          <div className="a-actions">
            <button
              type="button"
              className="s-btn s-btn-quiet"
              onClick={() => {
                void navigator.clipboard
                  .writeText(text)
                  .then(() => setCopied("Copied."))
                  .catch(() => setCopied("Couldn’t copy. Select them instead."))
              }}
            >
              <UiIcon name="copy" size={20} />
              Copy
            </button>
            <button
              type="button"
              className="s-btn s-btn-quiet"
              onClick={() => {
                const url = URL.createObjectURL(
                  new Blob([`Driftnet backup codes\n\n${text}\n`], {
                    type: "text/plain",
                  })
                )
                const link = document.createElement("a")
                link.href = url
                link.download = "driftnet-backup-codes.txt"
                link.click()
                setTimeout(() => URL.revokeObjectURL(url), 1000)
              }}
            >
              <UiIcon name="download" size={20} />
              Download
            </button>
          </div>
          <output className="t-meta">{copied}</output>
          <button
            type="button"
            className="s-btn s-btn-main a-wide"
            onClick={() => {
              setShowing(false)
              setLeft(CODES_TOTAL)
              setCopied("")
            }}
          >
            I&rsquo;ve saved them
          </button>
        </div>
      ) : (
        <>
          {left <= 3 ? (
            <Note icon="error" tone="warn">
              Only {left} backup codes left. Make new ones before you run out.
            </Note>
          ) : null}
          <p className="a-strong">
            {left} of {CODES_TOTAL} backup codes left
          </p>
          <Act
            off={off}
            className="s-btn s-btn-quiet a-wide"
            onClick={() => sensitive(() => setAsking(true))}
          >
            <UiIcon name="key" size={20} />
            Make new codes
          </Act>
        </>
      )}
      <Dialog
        open={asking}
        title="Make new backup codes?"
        onClose={() => setAsking(false)}
      >
        <form
          className="a-form"
          method="post"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            const value = formText(
              new FormData(event.currentTarget),
              "password"
            )
            if (!value || value === "wrong") {
              setError(
                value
                  ? "That isn’t your password."
                  : "Enter your password to go on."
              )
              return
            }
            setError(undefined)
            setAsking(false)
            setShowing(true)
          }}
        >
          <p className="t-body">
            Your {left} unused codes stop working, and you get 10 new ones.
          </p>
          <input
            type="text"
            name="username"
            autoComplete="username"
            value={EMAIL}
            readOnly
            hidden
          />
          <Field label="Password" error={error}>
            {(props) => (
              <Secret
                name="password"
                autoComplete="current-password"
                props={props}
              />
            )}
          </Field>
          <div className="a-dialog-actions">
            <button
              type="button"
              className="s-btn s-btn-quiet"
              onClick={() => setAsking(false)}
            >
              Cancel
            </button>
            <button type="submit" className="s-btn s-btn-main">
              Make new codes
            </button>
          </div>
        </form>
      </Dialog>
    </Card>
  )
}

function EmailCard({
  start,
  off,
  sensitive,
}: {
  start: DevicesState
  off?: string
  sensitive: Sensitive
}) {
  const [pending, setPending] = useState<string | null>(
    start === "emailpending" ? "studio@example.com" : null
  )
  const [changing, setChanging] = useState(false)
  const [error, setError] = useState<string | undefined>()
  const [sent, setSent] = useState("")
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (changing) field.current?.focus()
  }, [changing])
  return (
    <Card id="a-email" title="Email">
      <p className="a-strong">{EMAIL}</p>
      <p className="t-meta">Password resets and sign-in alerts go here.</p>
      {pending ? (
        <>
          <Note icon="mail">
            Check the new inbox: a link went to {pending}. {EMAIL} keeps working
            until you open it.
          </Note>
          <div className="a-actions">
            <Act off={off} onClick={() => setSent("Sent again.")}>
              Send again
            </Act>
            <Act
              off={off}
              onClick={() => {
                setPending(null)
                setSent("Change cancelled.")
              }}
            >
              Cancel change
            </Act>
          </div>
        </>
      ) : changing ? (
        <form
          className="a-form"
          method="post"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            const value = field.current?.value.trim() ?? ""
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
              setError("That doesn’t look like an email address.")
              field.current?.focus()
              return
            }
            setError(undefined)
            sensitive(() => {
              setChanging(false)
              setPending(value)
            })
          }}
        >
          <Field label="New email" error={error}>
            {(props) => (
              <input
                {...props}
                ref={field}
                type="email"
                name="email"
                autoComplete="email"
                spellCheck={false}
              />
            )}
          </Field>
          <div className="a-actions">
            <button
              type="submit"
              className="s-btn s-btn-main"
              aria-disabled={off ? true : undefined}
              aria-describedby={off}
            >
              Send link
            </button>
            <button
              type="button"
              className="s-btn s-btn-quiet"
              onClick={() => setChanging(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <Act
          off={off}
          className="s-btn s-btn-quiet a-wide"
          onClick={() => setChanging(true)}
        >
          <UiIcon name="mail" size={20} />
          Change email
        </Act>
      )}
      <output className="s-vh">{sent}</output>
    </Card>
  )
}
