// DN-12 run 2: sign-in, three flows (docs/design/briefs/dn-12-run-2-sign-in.md).
// Outside the shell: the wallpaper and one glass card. Everything is
// simulated: no request leaves the page, the passkey prompt is a timer, and
// the human check is a marked stand-in for Turnstile.
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react"
import { UiIcon } from "./icons"
import type { Theme } from "./types"
import { Wallpaper } from "./wallpaper"

export type Flow = "touch" | "field" | "both"
export type SignInState =
  | "ready"
  | "waiting"
  | "cancelled"
  | "nopasskey"
  | "password"
  | "code"
  | "backup"
  | "wrong"
  | "wrongcode"
  | "limited"
  | "check"
  | "offline"
  | "forgot"
  | "sent"
  | "reset"
  | "expired"
  | "signedout"
  | "nudge"

type Screen =
  | "ready"
  | "waiting"
  | "cancelled"
  | "nopasskey"
  | "password"
  | "code"
  | "backup"
  | "forgot"
  | "sent"
  | "reset"
  | "expired"
  | "nudge"
  | "adding"

type Notice = "signedout" | "changed" | null
type FormError = "wrong" | "wrongcode" | null

export const EMAIL = "owner@example.com"
// The HTML autofill token "webauthn" asks the browser to offer passkeys in
// the field's autofill list (Conditional UI). It is valid HTML; the
// jsx-a11y autocomplete-valid rule predates it and only reads literals.
const PASSKEY_AUTOFILL = "username webauthn"
const PROMPT_MS = 2400
const CHECK_MS = 3000
const LIMIT_S = 240

function start(state: SignInState): {
  screen: Screen
  error: FormError
  notice: Notice
} {
  if (state === "wrong")
    return { screen: "password", error: "wrong", notice: null }
  if (state === "wrongcode")
    return { screen: "code", error: "wrongcode", notice: null }
  if (state === "signedout")
    return { screen: "ready", error: null, notice: "signedout" }
  if (state === "limited")
    return { screen: "password", error: null, notice: null }
  if (state === "check" || state === "offline")
    return { screen: "ready", error: null, notice: null }
  return { screen: state, error: null, notice: null }
}

/** Seconds left until the sign-in form takes tries again. */
function useCountdown(from: number) {
  const [left, setLeft] = useState(from)
  useEffect(() => {
    if (from === 0) return
    const timer = setInterval(
      () => setLeft((value) => Math.max(0, value - 1)),
      1000
    )
    return () => clearInterval(timer)
  }, [from])
  return left
}

function useOnline(startOffline: boolean) {
  const [offline, setOffline] = useState(startOffline)
  useEffect(() => {
    const down = () => setOffline(true)
    const up = () => setOffline(false)
    window.addEventListener("offline", down)
    window.addEventListener("online", up)
    return () => {
      window.removeEventListener("offline", down)
      window.removeEventListener("online", up)
    }
  }, [])
  return offline
}

export function SignIn({
  flow,
  theme,
  state,
  onDone,
}: {
  flow: Flow
  theme: Theme
  state: SignInState
  onDone: () => void
}) {
  const first = start(state)
  const [screen, setScreen] = useState<Screen>(first.screen)
  const [error, setError] = useState<FormError>(first.error)
  const [notice, setNotice] = useState<Notice>(first.notice)
  const offline = useOnline(state === "offline")
  const limitLeft = useCountdown(state === "limited" ? LIMIT_S : 0)
  const [checking, setChecking] = useState(state === "check")
  const heading = useRef<HTMLHeadingElement>(null)
  const shown = useRef(first.screen)

  useEffect(() => {
    if (!checking) return
    const timer = setTimeout(() => setChecking(false), CHECK_MS)
    return () => clearTimeout(timer)
  }, [checking])

  // The passkey prompt (and adding one) is a timer here: the real one is the
  // browser's own sheet.
  useEffect(() => {
    if (screen !== "waiting" && screen !== "adding") return
    const timer = setTimeout(onDone, PROMPT_MS)
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape")
        setScreen(screen === "adding" ? "nudge" : "cancelled")
    }
    window.addEventListener("keydown", escape)
    return () => {
      clearTimeout(timer)
      window.removeEventListener("keydown", escape)
    }
  }, [screen, onDone])

  // A new step takes focus to its heading; the first screen doesn't (and
  // React's dev double effects see the same screen, so they don't either).
  useEffect(() => {
    if (shown.current === screen) return
    shown.current = screen
    heading.current?.focus()
  }, [screen])

  const go = (next: Screen) => {
    setError(null)
    setNotice(null)
    setScreen(next)
  }
  const limited = limitLeft > 0
  // Why the sign-in buttons are off, if they are.
  const blocked = offline
    ? "Signing in needs a connection."
    : checking
      ? "Waiting for the human check."
      : null

  const ctx: Ctx = {
    flow,
    heading,
    go,
    error,
    setError,
    blocked,
    limited,
    limitLeft,
    onPasskey: () => go("waiting"),
    onSaved: () => {
      go("ready")
      setNotice("changed")
    },
  }

  return (
    <div className="wall wall-type-a glass accent-3 si-wall" data-theme={theme}>
      <Wallpaper theme={theme} />
      <main className="si-page">
        <p className="si-mark">
          <Mark />
          Driftnet
        </p>
        <section className="s-block s-frost si-card" aria-labelledby="si-h">
          {offline ? (
            <Note icon="offline" id="si-blocked">
              Signing in needs a connection.
            </Note>
          ) : null}
          {notice === "signedout" ? (
            <Note icon="lock">You were signed out on this device.</Note>
          ) : null}
          {notice === "changed" ? (
            <Note icon="key">Password saved. Sign in with it.</Note>
          ) : null}
          <Step screen={screen} ctx={ctx} onDone={onDone} />
          {checking && (screen === "ready" || screen === "password") ? (
            <div
              className="si-turnstile"
              id={offline ? undefined : "si-blocked"}
            >
              <span className="si-spin" aria-hidden="true" />
              <span>
                Checking you&rsquo;re a person.
                <span className="t-meta si-standin">
                  Prototype stand-in for Cloudflare Turnstile
                </span>
              </span>
            </div>
          ) : null}
        </section>
      </main>
    </div>
  )
}

type Ctx = {
  flow: Flow
  heading: RefObject<HTMLHeadingElement | null>
  go: (next: Screen) => void
  error: FormError
  setError: (error: FormError) => void
  blocked: string | null
  limited: boolean
  limitLeft: number
  onPasskey: () => void
  onSaved: () => void
}

function Step({
  screen,
  ctx,
  onDone,
}: {
  screen: Screen
  ctx: Ctx
  onDone: () => void
}) {
  const { go, heading } = ctx
  switch (screen) {
    case "ready":
      return <Ready ctx={ctx} />
    case "password":
      return ctx.flow === "both" ? (
        <Ready ctx={ctx} />
      ) : (
        <>
          <Back onClick={() => go("ready")} />
          <Title heading={heading}>Sign in with your password</Title>
          <PasswordForm ctx={ctx} submit="Sign in" />
          <Forgot go={go} />
        </>
      )
    case "waiting":
    case "adding":
      return (
        <>
          <Title heading={heading}>Check your device</Title>
          <div className="si-wait" aria-hidden="true">
            <UiIcon name="fingerprint" size={56} />
          </div>
          <output className="t-body si-center">
            {screen === "adding"
              ? "Follow your device’s prompt to save a passkey for Driftnet."
              : "Use your fingerprint or screen lock in the prompt that just opened."}
          </output>
          <button
            type="button"
            className="s-btn s-btn-quiet si-wide"
            onClick={() => go(screen === "adding" ? "nudge" : "cancelled")}
          >
            Cancel
          </button>
        </>
      )
    case "cancelled":
      return (
        <>
          <Title heading={heading}>Sign in</Title>
          <output className="t-body">
            Nothing changed. Try again, or use your password.
          </output>
          <PasskeyButton ctx={ctx} label="Try again" />
          <LinkButton onClick={() => go("password")}>
            Use email and password
          </LinkButton>
        </>
      )
    case "nopasskey":
      return (
        <>
          <Back onClick={() => go("ready")} />
          <Title heading={heading}>No passkey on this device</Title>
          <p className="t-body">
            This device doesn&rsquo;t have your Driftnet passkey yet. Sign in
            with your password, then you can add one.
          </p>
          <button
            type="button"
            className="s-btn s-btn-main si-wide"
            onClick={() => go("password")}
          >
            Use email and password
          </button>
        </>
      )
    case "code":
      return <CodeStep ctx={ctx} />
    case "backup":
      return <BackupStep ctx={ctx} />
    case "forgot":
      return <ForgotStep ctx={ctx} />
    case "sent":
      return (
        <>
          <Title heading={heading}>Check your email</Title>
          <p className="t-body">
            If that&rsquo;s your email, a reset link is on its way. It works
            once, for 1 hour.
          </p>
          <button
            type="button"
            className="s-btn s-btn-quiet si-wide"
            onClick={() => go("ready")}
          >
            Back to sign in
          </button>
        </>
      )
    case "reset":
      return <ResetStep ctx={ctx} />
    case "expired":
      return (
        <>
          <Title heading={heading}>This link no longer works</Title>
          <p className="t-body">
            Reset links work once, for 1 hour. Ask for a new one and use the
            newest email.
          </p>
          <button
            type="button"
            className="s-btn s-btn-main si-wide"
            onClick={() => go("forgot")}
          >
            Send a new link
          </button>
          <LinkButton onClick={() => go("ready")}>Back to sign in</LinkButton>
        </>
      )
    case "nudge":
      return (
        <>
          <Title heading={heading}>Use your fingerprint next time?</Title>
          <p className="t-body">
            Add a passkey on this device and you won&rsquo;t need your password
            or a code here again.
          </p>
          <button
            type="button"
            className="s-btn s-btn-main si-wide"
            onClick={() => go("adding")}
          >
            <UiIcon name="fingerprint" />
            Add a passkey
          </button>
          <button
            type="button"
            className="s-btn s-btn-quiet si-wide"
            onClick={onDone}
          >
            Not now
          </button>
        </>
      )
  }
}

/** The first screen: what each flow shows before you act. */
function Ready({ ctx }: { ctx: Ctx }) {
  const { flow, heading, go } = ctx
  const last = <p className="t-meta">Last signed in with your passkey.</p>
  if (flow === "touch")
    return (
      <>
        <Title heading={heading}>Sign in</Title>
        {last}
        <PasskeyButton ctx={ctx} label="Sign in with your passkey" />
        <LinkButton onClick={() => go("password")}>
          Use email and password
        </LinkButton>
      </>
    )
  if (flow === "field") return <EmailFirst ctx={ctx} last={last} />
  return (
    <>
      <Title heading={heading}>Sign in</Title>
      {last}
      <PasskeyButton ctx={ctx} label="Sign in with your passkey" />
      <p className="t-meta si-or">or</p>
      <PasswordForm ctx={ctx} submit="Sign in with password" quiet />
      <Forgot go={go} />
    </>
  )
}

/** 2 One field: the email field is where the browser offers the passkey
 *  (autocomplete "username webauthn", Conditional UI). */
function EmailFirst({ ctx, last }: { ctx: Ctx; last: ReactNode }) {
  const { heading, go, blocked } = ctx
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  return (
    <>
      <Title heading={heading}>Sign in</Title>
      {last}
      <form
        method="post"
        noValidate
        className="si-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (blocked) return
          const value = field.current?.value.trim() ?? ""
          const why = emailProblem(value)
          setProblem(why)
          if (why) field.current?.focus()
          else go("waiting")
        }}
      >
        <Field
          label="Email"
          error={problem}
          hint="Tap the field: your browser offers your passkey."
        >
          {(props) => (
            <input
              {...props}
              ref={field}
              name="email"
              type="email"
              autoComplete={PASSKEY_AUTOFILL}
              defaultValue={EMAIL}
            />
          )}
        </Field>
        <Submit blocked={blocked}>Continue</Submit>
      </form>
      <LinkButton onClick={() => go("password")}>
        Use a password instead
      </LinkButton>
    </>
  )
}

function PasswordForm({
  ctx,
  submit,
  quiet = false,
}: {
  ctx: Ctx
  submit: string
  quiet?: boolean
}) {
  const { go, error, setError, blocked, limited, limitLeft } = ctx
  const [problems, setProblems] = useState<{
    email: string | null
    password: string | null
  }>({ email: null, password: null })
  const email = useRef<HTMLInputElement>(null)
  const password = useRef<HTMLInputElement>(null)
  const wrongId = useId()
  const minutes = Math.ceil(limitLeft / 60)
  const limitText = `Too many tries. Try again in ${minutes} ${
    minutes === 1 ? "minute" : "minutes"
  }.`
  const off = blocked ?? (limited ? limitText : null)
  return (
    <form
      method="post"
      noValidate
      className="si-form"
      onSubmit={(event) => {
        event.preventDefault()
        if (off) return
        const next = {
          email: emailProblem(email.current?.value.trim() ?? ""),
          password: password.current?.value ? null : "Enter your password.",
        }
        setProblems(next)
        setError(null)
        if (next.email) return email.current?.focus()
        if (next.password) return password.current?.focus()
        // Prototype: the password "wrong" shows the wrong-details state.
        if (password.current?.value === "wrong") {
          setError("wrong")
          return password.current.focus()
        }
        go("code")
      }}
    >
      {limited ? (
        <Note icon="clock" id="si-limit">
          {limitText}
        </Note>
      ) : null}
      <Field
        label="Email"
        error={problems.email}
        invalid={error === "wrong"}
        describedBy={error === "wrong" ? wrongId : undefined}
      >
        {(props) => (
          <input
            {...props}
            ref={email}
            name="email"
            type="email"
            autoComplete="username"
            defaultValue={EMAIL}
          />
        )}
      </Field>
      <Field
        label="Password"
        error={problems.password}
        invalid={error === "wrong"}
        describedBy={error === "wrong" ? wrongId : undefined}
      >
        {(props) => (
          <Secret {...props} ref={password} autoComplete="current-password" />
        )}
      </Field>
      {error === "wrong" ? (
        <p className="si-error" id={wrongId}>
          Email or password is wrong.
        </p>
      ) : null}
      <Submit
        blocked={off}
        describedBy={blocked ? "si-blocked" : limited ? "si-limit" : undefined}
        quiet={quiet}
      >
        {submit}
      </Submit>
    </form>
  )
}

function CodeStep({ ctx }: { ctx: Ctx }) {
  const { heading, go, error, setError, blocked } = ctx
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const trustId = useId()
  const message =
    problem ??
    (error === "wrongcode"
      ? "That code didn’t work. Codes change every 30 seconds."
      : null)
  return (
    <>
      <Back onClick={() => go("password")} />
      <Title heading={heading}>Enter the 6-digit code</Title>
      <p className="t-body">From the authenticator app on your phone.</p>
      <form
        method="post"
        noValidate
        className="si-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (blocked) return
          const value = (field.current?.value ?? "").replace(/\s/g, "")
          setError(null)
          if (!/^\d{6}$/.test(value)) {
            setProblem("Enter the 6 digits from your authenticator app.")
            return field.current?.focus()
          }
          setProblem(null)
          // Prototype: 000000 is the code that doesn't work.
          if (value === "000000") {
            setError("wrongcode")
            return field.current?.focus()
          }
          go("nudge")
        }}
      >
        <Field label="Code" error={message} className="si-code">
          {(props) => (
            <input
              {...props}
              ref={field}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={7}
            />
          )}
        </Field>
        <div className="si-check">
          <input
            type="checkbox"
            name="trustDevice"
            id={trustId}
            aria-describedby={`${trustId}-hint`}
          />
          <div>
            <label htmlFor={trustId}>Trust this device for 30 days</label>
            <p className="t-meta si-check-hint" id={`${trustId}-hint`}>
              No code on this device until then.
            </p>
          </div>
        </div>
        <Submit blocked={blocked}>Verify</Submit>
      </form>
      <LinkButton onClick={() => go("backup")}>
        Use a backup code instead
      </LinkButton>
    </>
  )
}

function BackupStep({ ctx }: { ctx: Ctx }) {
  const { heading, go, blocked } = ctx
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  return (
    <>
      <Back onClick={() => go("code")} />
      <Title heading={heading}>Use a backup code</Title>
      <p className="t-body">
        One of the codes you saved when you set up two-factor. Each works once.
      </p>
      <form
        method="post"
        noValidate
        className="si-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (blocked) return
          if (!field.current?.value.trim()) {
            setProblem("Enter a backup code.")
            return field.current?.focus()
          }
          go("nudge")
        }}
      >
        <Field label="Backup code" error={problem}>
          {(props) => (
            <input
              {...props}
              ref={field}
              name="code"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
            />
          )}
        </Field>
        <Submit blocked={blocked}>Verify</Submit>
      </form>
      <LinkButton onClick={() => go("code")}>
        Use the 6-digit code instead
      </LinkButton>
    </>
  )
}

function ForgotStep({ ctx }: { ctx: Ctx }) {
  const { heading, go, blocked } = ctx
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  return (
    <>
      <Back onClick={() => go("password")} />
      <Title heading={heading}>Reset your password</Title>
      <p className="t-body">
        Enter your email. If it&rsquo;s yours, a link to set a new password
        arrives in a minute.
      </p>
      <form
        method="post"
        noValidate
        className="si-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (blocked) return
          const why = emailProblem(field.current?.value.trim() ?? "")
          setProblem(why)
          if (why) field.current?.focus()
          else go("sent")
        }}
      >
        <Field label="Email" error={problem}>
          {(props) => (
            <input
              {...props}
              ref={field}
              name="email"
              type="email"
              autoComplete="username"
            />
          )}
        </Field>
        <Submit blocked={blocked}>Send link</Submit>
      </form>
    </>
  )
}

function ResetStep({ ctx }: { ctx: Ctx }) {
  const { heading, blocked } = ctx
  const [problem, setProblem] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  return (
    <>
      <Title heading={heading}>Set a new password</Title>
      <form
        method="post"
        noValidate
        className="si-form"
        onSubmit={(event) => {
          event.preventDefault()
          if (blocked) return
          if ((field.current?.value.length ?? 0) < 12) {
            setProblem("Use at least 12 characters.")
            return field.current?.focus()
          }
          ctx.onSaved()
        }}
      >
        <Field
          label="New password"
          error={problem}
          hint="At least 12 characters. A passphrase works well."
        >
          {(props) => (
            <Secret {...props} ref={field} autoComplete="new-password" />
          )}
        </Field>
        <Submit blocked={blocked}>Save password</Submit>
      </form>
    </>
  )
}

/* ---- Small parts ---- */

function Title({
  heading,
  children,
}: {
  heading: Ctx["heading"]
  children: ReactNode
}) {
  return (
    <h1 className="si-title" id="si-h" ref={heading} tabIndex={-1}>
      {children}
    </h1>
  )
}

function Mark() {
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <path
        d="M6 19c3.3-5.3 6.7-5.3 10 0s6.7 5.3 10 0"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="16" cy="10" r="2.5" fill="currentColor" />
    </svg>
  )
}

function Note({
  icon,
  id,
  children,
}: {
  icon: "offline" | "lock" | "key" | "clock"
  id?: string
  children: ReactNode
}) {
  return (
    <output className="si-note" id={id}>
      <UiIcon name={icon} size={20} />
      <span>{children}</span>
    </output>
  )
}

function PasskeyButton({ ctx, label }: { ctx: Ctx; label: string }) {
  const { blocked, onPasskey } = ctx
  return (
    <button
      type="button"
      className="s-btn s-btn-main si-wide"
      aria-disabled={blocked ? true : undefined}
      aria-describedby={blocked ? "si-blocked" : undefined}
      onClick={blocked ? undefined : onPasskey}
    >
      <UiIcon name="fingerprint" />
      {label}
    </button>
  )
}

function Submit({
  blocked,
  describedBy = "si-blocked",
  quiet = false,
  children,
}: {
  blocked: string | null
  describedBy?: string
  quiet?: boolean
  children: ReactNode
}) {
  return (
    <button
      type="submit"
      className={`s-btn ${quiet ? "s-btn-quiet" : "s-btn-main"} si-wide`}
      aria-disabled={blocked ? true : undefined}
      aria-describedby={blocked ? describedBy : undefined}
    >
      {children}
    </button>
  )
}

function Back({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" className="si-back" onClick={onClick}>
      <UiIcon name="back" size={20} />
      Back
    </button>
  )
}

function LinkButton({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button type="button" className="si-link" onClick={onClick}>
      {children}
    </button>
  )
}

function Forgot({ go }: { go: Ctx["go"] }) {
  return <LinkButton onClick={() => go("forgot")}>Forgot password?</LinkButton>
}

type InputProps = {
  id: string
  "aria-invalid"?: true
  "aria-describedby"?: string
}

function Field({
  label,
  error,
  hint,
  invalid = false,
  describedBy,
  className = "",
  children,
}: {
  label: string
  error: string | null
  hint?: string
  invalid?: boolean
  describedBy?: string
  className?: string
  children: (props: InputProps) => ReactNode
}) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const described = [
    error ? errorId : null,
    hint ? hintId : null,
    describedBy ?? null,
  ]
    .filter(Boolean)
    .join(" ")
  return (
    <div className={`s-field si-field ${className}`}>
      <label htmlFor={id} className="si-label">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error || invalid ? true : undefined,
        "aria-describedby": described || undefined,
      })}
      {error ? (
        <p className="si-error" id={errorId}>
          {error}
        </p>
      ) : null}
      {hint ? (
        <p className="t-meta" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  )
}

/** A password field with a show/hide button inside it. */
function Secret({
  ref,
  autoComplete,
  ...props
}: InputProps & {
  ref: Ref<HTMLInputElement>
  autoComplete: "current-password" | "new-password"
}) {
  const [shown, setShown] = useState(false)
  return (
    <div className="si-secret">
      <input
        {...props}
        ref={ref}
        name="password"
        type={shown ? "text" : "password"}
        autoComplete={autoComplete}
        autoCapitalize="none"
        spellCheck={false}
      />
      <button
        type="button"
        className="si-eye"
        aria-label="Show password"
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
      >
        <UiIcon name={shown ? "eyeOff" : "eye"} size={22} />
      </button>
    </div>
  )
}

function emailProblem(value: string): string | null {
  if (!value) return "Enter your email."
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    return "That doesn’t look like an email address."
  return null
}
