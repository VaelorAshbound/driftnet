// DN-12 run 3: parts shared by the three account pages.
import {
  useEffect,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react"
import { UiIcon, type UiName } from "./icons"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
} from "./parts"

/** How long the fake system prompts (passkey, notification permission)
 *  stay up before they "succeed". */
export const PROMPT_MS = 2400
export const SAVE_MS = 700

export function useOnline(startOffline: boolean) {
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

const WIDE = "(min-width: 1024px)"
/** Columns' side column exists from 1024px. */
export function useWide() {
  return useSyncExternalStore(
    (change) => {
      const query = window.matchMedia(WIDE)
      query.addEventListener("change", change)
      return () => query.removeEventListener("change", change)
    },
    () => window.matchMedia(WIDE).matches,
    () => false
  )
}

/** A section card: a glass block with its heading. */
export function Card({
  id,
  title,
  children,
  aside,
  className = "",
}: {
  id: string
  title: string
  children: ReactNode
  aside?: ReactNode
  className?: string
}) {
  return (
    <section
      className={`s-block s-frost a-card ${className}`}
      aria-labelledby={`${id}-h`}
      id={id}
    >
      <div className="a-card-head">
        <h2 className="t-head a-card-title" id={`${id}-h`} tabIndex={-1}>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  )
}

export type InputProps = {
  id: string
  "aria-invalid": true | undefined
  "aria-describedby": string | undefined
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string
  error?: string
  hint?: string
  children: (props: InputProps) => ReactNode
}) {
  const id = useId()
  const errorId = `${id}-error`
  const hintId = `${id}-hint`
  const described = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(" ")
  return (
    <div className="s-field a-field">
      <label htmlFor={id} className="a-label">
        {label}
      </label>
      {children({
        id,
        "aria-invalid": error ? true : undefined,
        "aria-describedby": described || undefined,
      })}
      {error ? (
        <p className="a-error" id={errorId}>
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

/** A native checkbox shown as a switch (the Base UI switch puts an inline
 *  style on its input, which the CSP blocks: see gotchas). */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  disabledBy,
  extra,
}: {
  label: string
  hint?: string
  checked: boolean
  onChange: (checked: boolean) => void
  disabledBy?: string
  extra?: ReactNode
}) {
  const id = useId()
  const described = [hint ? `${id}-hint` : null, disabledBy ?? null]
    .filter(Boolean)
    .join(" ")
  return (
    <div className="a-toggle">
      <div className="a-toggle-text">
        <label htmlFor={id} className="a-label">
          {label}
        </label>
        {hint ? (
          <p className="t-meta" id={`${id}-hint`}>
            {hint}
          </p>
        ) : null}
        {extra}
      </div>
      <span className="a-switch">
        <input
          id={id}
          type="checkbox"
          role="switch"
          checked={checked}
          aria-checked={checked}
          aria-disabled={disabledBy ? true : undefined}
          aria-describedby={described || undefined}
          onChange={(event) => {
            if (disabledBy) return
            onChange(event.target.checked)
          }}
        />
        <span className="a-knob" aria-hidden="true" />
      </span>
    </div>
  )
}

/** A calm line in a card: a status, a reason, a warning. */
export function Note({
  id,
  icon,
  tone = "calm",
  children,
}: {
  id?: string
  icon: UiName
  tone?: "calm" | "warn"
  children: ReactNode
}) {
  return (
    <p className="a-note" id={id} data-tone={tone}>
      <UiIcon name={icon} size={20} />
      <span>{children}</span>
    </p>
  )
}

/** A modal dialog on the native element: the browser gives the top layer,
 *  the inert page, Escape and focus return. */
export function Dialog({
  open,
  title,
  children,
  onClose,
}: {
  open: boolean
  title: string
  children: ReactNode
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog
      ref={ref}
      className="a-dialog"
      aria-labelledby={`${id}-t`}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      {open ? (
        <div className="a-dialog-in">
          <h2 className="t-head" id={`${id}-t`}>
            {title}
          </h2>
          {children}
        </div>
      ) : null}
    </dialog>
  )
}

/** The passkey prompt, faked with a timer as in run 2: the card says what
 *  is happening; never a drawn OS dialog. */
export function PasskeyWait({
  open,
  title,
  text,
  onDone,
  onCancel,
}: {
  open: boolean
  title: string
  text: string
  onDone: () => void
  onCancel: () => void
}) {
  useEffect(() => {
    if (!open) return
    const timer = setTimeout(onDone, PROMPT_MS)
    return () => clearTimeout(timer)
  }, [open, onDone])
  return (
    <Dialog open={open} title={title} onClose={onCancel}>
      <div className="a-wait" aria-hidden="true">
        <UiIcon name="fingerprint" size={56} />
      </div>
      <p className="t-body">{text}</p>
      <div className="a-dialog-actions">
        <button type="button" className="s-btn s-btn-quiet" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </Dialog>
  )
}

export function Loading({ cards = 3 }: { cards?: number }) {
  return (
    <output className="a-loading" aria-busy="true">
      <span className="s-vh">Loading</span>
      {Array.from({ length: cards }, (_, index) => (
        <div key={index} className="s-block s-frost a-card a-skel">
          <Skeleton shape="title" w="s-w-40" />
          <Skeleton w="s-w-100" />
          <Skeleton w="s-w-70" />
        </div>
      ))}
    </output>
  )
}

/** Run 1's error card, for a page that didn't load. */
export function LoadFailed({
  what,
  onRetry,
}: {
  what: string
  onRetry: () => void
}) {
  return (
    <Empty className="s-block s-frost s-empty-page f-error">
      <EmptyHeader>
        <EmptyMedia>
          <UiIcon name="error" />
        </EmptyMedia>
        <EmptyTitle>{what} didn&rsquo;t load</EmptyTitle>
        <EmptyDescription>
          The server didn&rsquo;t answer in time. Nothing you did is lost.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <button type="button" className="s-btn s-btn-main" onClick={onRetry}>
          <UiIcon name="retry" size={20} />
          Retry
        </button>
        <p className="t-meta f-request">
          Request id{" "}
          <span className="f-id">0193c4e2-5b1a-7f3d-8e21-4a6b9c0d7e15</span>
        </p>
      </EmptyContent>
    </Empty>
  )
}

/** A page's two columns: the cards, and on wide screens the side column. */
export function Page({
  children,
  aside,
}: {
  children: ReactNode
  aside?: ReactNode
}) {
  return (
    <div className="s-content a-page">
      <div className="a-col">{children}</div>
      {aside ? <aside className="a-aside">{aside}</aside> : null}
    </div>
  )
}
