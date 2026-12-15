// DN-12 run 3: Notifications (shared by every variant). Fed by C5:
// push.subscribe / unsubscribe, push.preferences.get / update (mutedKinds,
// expectedVersion) and push.test. The browser's permission is faked with a
// timer; the real prompt can't be drawn.
import { useEffect, useRef, useState } from "react"
import { KINDS, PUSH_DEVICES, VALUES, type PushDevice } from "./account-data"
import {
  Card,
  LoadFailed,
  Loading,
  Note,
  Page,
  PROMPT_MS,
  SAVE_MS,
  Toggle,
  useOnline,
} from "./account-ui"
import { UiIcon } from "./icons"
import { Badge } from "./parts"
import { LOAD_MS } from "./stage"

export type NotifyState =
  | "ready"
  | "loading"
  | "notasked"
  | "blocked"
  | "unsupported"
  | "quiet"
  | "testfailed"
  | "conflict"
  | "offline"
  | "error"

type Permission = "on" | "asking" | "notasked" | "blocked" | "unsupported"
const NET = "a-push-net"

function startPermission(state: NotifyState): Permission {
  if (state === "notasked" || state === "blocked" || state === "unsupported")
    return state
  return "on"
}

export function NotifyPage({
  state,
  onSchedule,
}: {
  state: NotifyState
  onSchedule: () => void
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
  const [permission, setPermission] = useState<Permission>(
    startPermission(state)
  )
  useEffect(() => {
    if (permission !== "asking") return
    const timer = setTimeout(() => setPermission("on"), PROMPT_MS)
    return () => clearTimeout(timer)
  }, [permission])

  if (phase === "loading")
    return (
      <Page>
        <Loading cards={3} />
      </Page>
    )
  if (phase === "error")
    return (
      <Page>
        <LoadFailed
          what="Notifications"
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
      <PhoneCard
        permission={permission}
        off={off}
        start={state}
        onAsk={() => setPermission("asking")}
        onTurnOff={() => setPermission("notasked")}
      />
      <KindsCard start={state} off={off} />
      <QuietCard quiet={state === "quiet"} onSchedule={onSchedule} />
      <OthersCard off={off} />
    </Page>
  )
}

function PhoneCard({
  permission,
  off,
  start,
  onAsk,
  onTurnOff,
}: {
  permission: Permission
  off?: string
  start: NotifyState
  onAsk: () => void
  onTurnOff: () => void
}) {
  const [test, setTest] = useState<"" | "sending" | "sent" | "failed">(
    start === "testfailed" ? "failed" : ""
  )
  const badge =
    permission === "on" ? (
      <Badge variant="secondary">On</Badge>
    ) : permission === "blocked" ? (
      <Badge variant="outline">Blocked</Badge>
    ) : null
  return (
    <Card id="a-phone" title="This phone" aside={badge}>
      {permission === "on" && test !== "failed" ? (
        <>
          <p className="t-body">
            Notifications reach this phone, even when Driftnet is closed.
          </p>
          <div className="a-actions">
            <button
              type="button"
              className="s-btn s-btn-main"
              aria-disabled={off || test === "sending" ? true : undefined}
              aria-describedby={off}
              onClick={() => {
                if (off || test === "sending") return
                setTest("sending")
                setTimeout(() => setTest("sent"), SAVE_MS)
              }}
            >
              <UiIcon name="bell" size={20} />
              {test === "sending" ? "Sending…" : "Send a test"}
            </button>
            <button
              type="button"
              className="s-btn s-btn-quiet"
              aria-disabled={off ? true : undefined}
              aria-describedby={off}
              onClick={() => {
                if (!off) onTurnOff()
              }}
            >
              Turn off here
            </button>
          </div>
          <output className="t-meta">
            {test === "sent" ? "Sent. It should arrive in a few seconds." : ""}
          </output>
        </>
      ) : null}
      {permission === "on" && test === "failed" ? (
        <>
          <Note icon="error" tone="warn">
            This phone stopped getting notifications. Turn them on again.
          </Note>
          <button
            type="button"
            className="s-btn s-btn-main a-wide"
            aria-disabled={off ? true : undefined}
            aria-describedby={off}
            onClick={() => {
              if (!off) setTest("")
            }}
          >
            Turn on again
          </button>
        </>
      ) : null}
      {permission === "notasked" ? (
        <>
          <p className="t-body">
            Get a notification when drafts are ready, a reply arrives or a
            payment comes in. Your browser asks first.
          </p>
          <button
            type="button"
            className="s-btn s-btn-main a-wide"
            aria-disabled={off ? true : undefined}
            aria-describedby={off}
            onClick={() => {
              if (!off) onAsk()
            }}
          >
            <UiIcon name="bell" size={20} />
            Turn on notifications
          </button>
        </>
      ) : null}
      {permission === "asking" ? (
        <Note icon="bell">
          Your browser is asking. Choose Allow to get notifications.
        </Note>
      ) : null}
      {permission === "blocked" ? (
        <>
          <p className="t-body">
            Notifications are blocked for Driftnet in this browser. To allow
            them again:
          </p>
          <ol className="a-steps">
            <li>Tap the icon left of the address, or open the menu ⋮.</li>
            <li>Open Permissions, or Site settings.</li>
            <li>Set Notifications to Allow, then come back here.</li>
          </ol>
        </>
      ) : null}
      {permission === "unsupported" ? (
        <p className="t-body">
          This browser can&rsquo;t show notifications. Install Driftnet first:
          open the browser menu and choose Install app.
        </p>
      ) : null}
    </Card>
  )
}

function KindsCard({ start, off }: { start: NotifyState; off?: string }) {
  const [muted, setMuted] = useState<readonly string[]>(
    start === "conflict" ? ["system", "reply-received"] : ["system"]
  )
  const [conflict, setConflict] = useState(start === "conflict")
  const [said, setSaid] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  return (
    <Card id="a-kinds" title="What to send">
      {conflict ? (
        <Note icon="devices" tone="warn">
          These changed on another device. You&rsquo;re seeing the newest.
        </Note>
      ) : null}
      <div className="a-toggles">
        {KINDS.map((kind) => (
          <Toggle
            key={kind.id}
            label={kind.label}
            hint={`Like “${kind.example}”`}
            checked={!muted.includes(kind.id)}
            disabledBy={off}
            extra={
              kind.throughQuiet ? (
                <span className="a-tag">
                  <UiIcon name="clock" size={16} />
                  Comes through quiet hours
                </span>
              ) : null
            }
            onChange={(on) => {
              setConflict(false)
              setMuted((all) =>
                on ? all.filter((id) => id !== kind.id) : [...all, kind.id]
              )
              setSaid("")
              clearTimeout(timer.current)
              timer.current = setTimeout(() => setSaid("Saved."), SAVE_MS)
            }}
          />
        ))}
      </div>
      <output className="t-meta a-saved-line">{said}</output>
      <p className="t-meta">
        Notifications say how many, never who: lead names stay in the app.
      </p>
    </Card>
  )
}

function QuietCard({
  quiet,
  onSchedule,
}: {
  quiet: boolean
  onSchedule: () => void
}) {
  const { quietStart, quietEnd } = VALUES.schedule
  return (
    <Card id="a-quiet" title="Quiet hours">
      {quiet ? (
        <Note icon="clock">
          Quiet until {quietEnd}. Held notifications arrive as one summary.
        </Note>
      ) : null}
      <p className="t-body">
        {quietStart} to {quietEnd}, overnight. Notifications wait, except job
        failed and payment received.
      </p>
      <button type="button" className="a-link a-go" onClick={onSchedule}>
        Change in Settings, Schedule
        <UiIcon name="chevron" size={18} />
      </button>
    </Card>
  )
}

function OthersCard({ off }: { off?: string }) {
  const [devices, setDevices] =
    useState<readonly (PushDevice & { removed?: boolean })[]>(PUSH_DEVICES)
  const list = useRef<HTMLUListElement>(null)
  const focus = (id: string) =>
    requestAnimationFrame(() =>
      list.current
        ?.querySelector<HTMLElement>(`[data-row="${id}"] button`)
        ?.focus()
    )
  const set = (id: string, removed: boolean) => {
    setDevices((all) =>
      all.map((item) => (item.id === id ? { ...item, removed } : item))
    )
    focus(id)
  }
  return (
    <Card id="a-others" title="Other devices">
      {devices.length === 0 ? (
        <p className="t-body">No other device gets notifications.</p>
      ) : (
        <ul className="a-rows" ref={list}>
          {devices.map((device) => (
            <li key={device.id} className="a-device" data-row={device.id}>
              <span className="a-device-icon" aria-hidden="true">
                <UiIcon name="devices" />
              </span>
              <span className="a-device-text">
                <span className="a-strong">{device.name}</span>
                <span className="t-meta">
                  {device.removed
                    ? "Removed: gets nothing"
                    : "Gets notifications"}
                </span>
              </span>
              {device.removed ? (
                <button
                  type="button"
                  className="s-btn s-btn-quiet"
                  aria-label={`Undo, keep notifications on ${device.name}`}
                  onClick={() => set(device.id, false)}
                >
                  Undo
                </button>
              ) : (
                <button
                  type="button"
                  className="s-btn s-btn-quiet"
                  aria-label={`Remove ${device.name}`}
                  aria-disabled={off ? true : undefined}
                  aria-describedby={off}
                  onClick={() => {
                    if (!off) set(device.id, true)
                  }}
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
