// DN-11 prototype: the shell every variant wears, by the owner's rules: no
// title bar, a glass button in each top corner, a floating glass tab bar with
// five unlabeled icons, sheets that rise as glass. A variant passes its look
// (chrome.css custom properties, the lens) and draws only the Today screen.
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type RefObject,
} from "react"
import { Face, Meter, SiteShot } from "./art"
import {
  ELSEWHERE,
  SCREEN_EMPTY,
  TABS,
  useToday,
  type Demo,
  type Lead,
  type Reply,
  type ScreenId,
  type Today,
} from "./data"
import { LensDefs, useLens, type LensShape } from "./glass"
import {
  ArrowIcon,
  CheckIcon,
  MenuIcon,
  PlusIcon,
  ScreenIcon,
  SendIcon,
} from "./icons"
import { Sheet } from "./sheet"
import type { Theme } from "./types"

export type ShellContext = {
  today: Today
  openReply: (reply: Reply) => void
  openAudit: () => void
}

type LensLook = { shape: LensShape; bend: number; fringe: number }

export function Shell({
  name,
  lens,
  demo,
  theme,
  children,
}: {
  name: string
  lens: LensLook
  demo: Demo
  theme: Theme
  children: (context: ShellContext) => ReactNode
}) {
  const today = useToday(demo)
  const drawsLens = useLens()
  const [choice, setChoice] = useState<Theme | null>(null)
  const [reply, setReply] = useState<Reply | null>(null)
  const [audited, setAudited] = useState<Lead | null>(null)
  const [open, setOpen] = useState<"reply" | "audit" | "add" | "more" | null>(
    null
  )
  const close = () => setOpen(null)
  const label =
    [...TABS, ...ELSEWHERE].find((item) => item.id === today.screen)?.label ??
    "Today"

  return (
    <div
      className={`dn v-${name}`}
      data-theme={choice ?? theme}
      data-lens={drawsLens ? "" : undefined}
      data-screen={today.screen}
    >
      <LensDefs shape={lens.shape} bend={lens.bend} fringe={lens.fringe} />

      <header className="g-top">
        <button
          type="button"
          className="g-orb lg lg-orb"
          aria-label="Add a lead"
          onClick={() => setOpen("add")}
        >
          <PlusIcon />
        </button>
        <output className="g-island-slot">
          {today.toast && (
            <div key={today.toast.key} className="g-island">
              <span className="g-island-tick" aria-hidden="true">
                <CheckIcon size={14} />
              </span>
              <span className="g-island-text">{today.toast.text}</span>
              {today.toast.undo && (
                <button
                  type="button"
                  className="g-island-undo"
                  onClick={today.undo}
                >
                  Undo
                </button>
              )}
            </div>
          )}
        </output>
        <button
          type="button"
          className="g-orb lg lg-orb"
          aria-label="More"
          onClick={() => setOpen("more")}
        >
          <MenuIcon />
        </button>
      </header>

      <main className="g-main">
        {/* For screen readers only: the screen says what it is by content. */}
        <h1 className="g-vh">{label}</h1>
        {today.screen === "today" ? (
          children({
            today,
            openReply: (item) => {
              setReply(item)
              setOpen("reply")
            },
            openAudit: () => {
              setAudited(today.lead)
              setOpen("audit")
            },
          })
        ) : (
          <Elsewhere key={today.screen} screen={today.screen} />
        )}
      </main>

      <TabBar today={today} />

      <Sheet
        label={reply ? `Reply from ${reply.name}` : "Reply"}
        open={open === "reply"}
        onClose={close}
      >
        {reply && (
          <ReplyPanel
            reply={reply}
            onKeep={close}
            onHandled={() => {
              today.handle(reply.id)
              close()
            }}
          />
        )}
      </Sheet>
      <Sheet label="Audit" open={open === "audit"} onClose={close}>
        {audited && (
          <AuditPanel
            lead={audited}
            onDraft={() => {
              today.draftLead()
              close()
            }}
            onSkip={() => {
              today.dismissLead()
              close()
            }}
          />
        )}
      </Sheet>
      <Sheet label="Add a lead" open={open === "add"} onClose={close}>
        <AddPanel
          key={open === "add" ? "open" : "closed"}
          onAdd={(host) => {
            today.addLead(host)
            close()
          }}
        />
      </Sheet>
      <Sheet label="More" open={open === "more"} onClose={close}>
        <MorePanel
          theme={choice ?? theme}
          onTheme={setChoice}
          paused={today.paused}
          onPaused={today.setPaused}
          onGo={(screen) => {
            today.setScreen(screen)
            close()
          }}
        />
      </Sheet>
    </div>
  )
}

// ───────────────────────── the tab bar and its droplet ─────────────────

type Droplet = {
  /** Aim at a tab, or at the active one. */
  aim: (target: HTMLElement | null) => void
  snap: () => void
  stop: () => void
}

/**
 * The droplet rides a spring, so a new target only changes where it is
 * heading: it can be redirected mid-flight and keeps its speed. Its speed
 * stretches it along the way and thins it across, like liquid; it settles
 * round. Transform only. Stiffness and damping come from the variant's CSS.
 */
function createDroplet(host: HTMLElement, bead: HTMLElement): Droplet {
  const style = getComputedStyle(host)
  const stiffness = Number.parseFloat(style.getPropertyValue("--drop-k")) || 420
  const damping = Number.parseFloat(style.getPropertyValue("--drop-c")) || 28
  const still = window.matchMedia("(prefers-reduced-motion: reduce)")
  let x = 0
  let y = 0
  let vx = 0
  let vy = 0
  let tx = 0
  let ty = 0
  let frame = 0
  let last = 0
  let shown = false

  const paint = () => {
    const fast = Math.min(0.5, Math.abs(vx) / 1500)
    const tall = Math.min(0.5, Math.abs(vy) / 1500)
    const sx = 1 + fast - tall * 0.3
    const sy = 1 + tall - fast * 0.3
    bead.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`
  }
  const tick = (now: number) => {
    const dt = Math.min(0.034, (now - last) / 1000)
    last = now
    const step = dt / 4
    for (let index = 0; index < 4; index += 1) {
      vx += (-stiffness * (x - tx) - damping * vx) * step
      vy += (-stiffness * (y - ty) - damping * vy) * step
      x += vx * step
      y += vy * step
    }
    const resting =
      Math.abs(x - tx) < 0.2 &&
      Math.abs(y - ty) < 0.2 &&
      Math.abs(vx) < 4 &&
      Math.abs(vy) < 4
    if (resting) {
      x = tx
      y = ty
      vx = 0
      vy = 0
      frame = 0
      paint()
      return
    }
    paint()
    frame = requestAnimationFrame(tick)
  }
  const land = () => {
    x = tx
    y = ty
    vx = 0
    vy = 0
    cancelAnimationFrame(frame)
    frame = 0
    paint()
  }
  const active = () => host.querySelector<HTMLElement>("[aria-current='page']")

  return {
    aim: (target) => {
      const to = target ?? active()
      if (!to) {
        bead.style.opacity = "0"
        shown = false
        return
      }
      tx = to.offsetLeft
      ty = to.offsetTop
      bead.style.opacity = "1"
      if (!shown || still.matches) {
        shown = true
        land()
        return
      }
      if (frame === 0) {
        last = performance.now()
        frame = requestAnimationFrame(tick)
      }
    },
    snap: () => {
      const to = active()
      if (!to) return
      tx = to.offsetLeft
      ty = to.offsetTop
      land()
    },
    stop: () => cancelAnimationFrame(frame),
  }
}

function useDroplet(
  host: RefObject<HTMLElement | null>,
  bead: RefObject<HTMLElement | null>,
  screen: ScreenId
) {
  const droplet = useRef<Droplet | null>(null)
  useEffect(() => {
    if (!host.current || !bead.current) return
    const made = createDroplet(host.current, bead.current)
    droplet.current = made
    window.addEventListener("resize", made.snap)
    return () => {
      made.stop()
      window.removeEventListener("resize", made.snap)
      droplet.current = null
    }
  }, [host, bead])
  useEffect(() => {
    droplet.current?.aim(null)
  }, [screen])
  return (target: HTMLElement | null) => droplet.current?.aim(target)
}

function TabBar({ today }: { today: Today }) {
  const bar = useRef<HTMLElement>(null)
  const bead = useRef<HTMLSpanElement>(null)
  const reach = useDroplet(bar, bead, today.screen)
  return (
    <nav ref={bar} className="g-tabs lg lg-bar" aria-label="Main">
      <span ref={bead} className="g-drop" aria-hidden="true" />
      {TABS.map((tab) => {
        const on = tab.id === today.screen
        const count =
          tab.id === "approve"
            ? today.drafts.length
            : tab.id === "inbox"
              ? today.replies.length
              : 0
        return (
          <button
            key={tab.id}
            type="button"
            className="g-tab"
            aria-label={
              count > 0 ? `${tab.label}, ${count} waiting` : tab.label
            }
            aria-current={on ? "page" : undefined}
            // The droplet leans toward a pressed tab before the tap lands.
            onPointerDown={(event) => reach(event.currentTarget)}
            onPointerUp={() => reach(null)}
            onPointerCancel={() => reach(null)}
            onPointerLeave={() => reach(null)}
            onClick={() => today.setScreen(tab.id)}
          >
            <ScreenIcon id={tab.id} on={on} />
            {count > 0 && (
              <span className="g-badge" aria-hidden="true">
                <span key={count} className="g-badge-n">
                  {count}
                </span>
              </span>
            )}
          </button>
        )
      })}
    </nav>
  )
}

// ───────────────────────── what the sheets hold ─────────────────────────

function ReplyPanel({
  reply,
  onHandled,
  onKeep,
}: {
  reply: Reply
  onHandled: () => void
  onKeep: () => void
}) {
  return (
    <>
      <div className="p-head">
        <div className="p-head-art">
          <Face who={reply.person} />
        </div>
        <div>
          <h2 className="p-title">{reply.name}</h2>
          <p className="p-sub">
            {reply.company} · {reply.age} ago
          </p>
        </div>
      </div>
      <div className="p-card p-quote">
        <p>{reply.body}</p>
      </div>
      <div className="p-actions">
        <button type="button" className="p-btn" onClick={onKeep}>
          Keep
        </button>
        <button type="button" className="p-btn p-btn-main" onClick={onHandled}>
          <CheckIcon size={20} />
          Handled
        </button>
      </div>
    </>
  )
}

function AuditPanel({
  lead,
  onDraft,
  onSkip,
}: {
  lead: Lead
  onDraft: () => void
  onSkip: () => void
}) {
  return (
    <>
      <div className="p-head">
        <div className="p-head-art" data-shape="site">
          <SiteShot site={lead.site} />
        </div>
        <div>
          <h2 className="p-title">{lead.name}</h2>
          <p className="p-sub">
            {lead.kind} · {lead.place}
          </p>
        </div>
      </div>
      <div className="p-card">
        <p className="p-score">
          <b>{lead.score}</b>
          <span>out of 100</span>
        </p>
        <ul className="p-cats">
          {lead.categories.map((category) => (
            <li
              key={category.label}
              className="p-cat"
              data-low={category.score < 40 ? "" : undefined}
            >
              <span>{category.label}</span>
              <b>{category.score}</b>
              <Meter value={category.score} />
            </li>
          ))}
        </ul>
      </div>
      <div className="p-card">
        <ul className="p-issues">
          {lead.issues.map((issue) => (
            <li key={issue.label} data-severity={issue.severity}>
              {issue.label}
            </li>
          ))}
        </ul>
      </div>
      <div className="p-actions">
        <button type="button" className="p-btn" onClick={onSkip}>
          Skip
        </button>
        <button type="button" className="p-btn p-btn-main" onClick={onDraft}>
          <SendIcon size={20} />
          Draft a message
        </button>
      </div>
    </>
  )
}

/** "www.Example.com/contact" → "example.com", or null when it isn't one. */
function hostOf(raw: string): string | null {
  const text = raw.trim().toLowerCase()
  const host = text
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split(/[/?#]/)[0]
  return host && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(host) ? host : null
}

function AddPanel({ onAdd }: { onAdd: (host: string) => void }) {
  const [value, setValue] = useState("")
  const [missed, setMissed] = useState(false)
  const submit = (event: FormEvent) => {
    event.preventDefault()
    const host = hostOf(value)
    if (host) onAdd(host)
    else setMissed(true)
  }
  return (
    <form onSubmit={submit} noValidate>
      <div className="p-head">
        <h2 className="p-title">Whose site should the net catch?</h2>
      </div>
      <div className="p-card">
        <div className="p-field">
          <label htmlFor="add-lead-site">Website</label>
          <input
            id="add-lead-site"
            name="site"
            type="text"
            inputMode="url"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            enterKeyHint="go"
            placeholder="harborlight-dental.example"
            value={value}
            aria-invalid={missed ? "true" : undefined}
            aria-describedby="add-lead-hint"
            onChange={(event) => {
              setValue(event.target.value)
              setMissed(false)
            }}
          />
        </div>
        <p id="add-lead-hint" className="p-hint">
          {missed
            ? "That doesn't look like a site address. Try name.com."
            : "Driftnet audits the site, scores it, and writes you a first message."}
        </p>
      </div>
      <div className="p-actions">
        <button type="submit" className="p-btn p-btn-main">
          Audit this site
          <ArrowIcon size={20} />
        </button>
      </div>
    </form>
  )
}

const THEMES: { id: Theme; label: string }[] = [
  { id: "system", label: "Auto" },
  { id: "light", label: "Light" },
  { id: "dark", label: "Dark" },
]

function MorePanel({
  theme,
  onTheme,
  paused,
  onPaused,
  onGo,
}: {
  theme: Theme
  onTheme: (theme: Theme) => void
  paused: boolean
  onPaused: (paused: boolean) => void
  onGo: (screen: ScreenId) => void
}) {
  return (
    <>
      <div className="p-card p-rows">
        {ELSEWHERE.map((item) => (
          <button
            key={item.id}
            type="button"
            className="p-row"
            onClick={() => onGo(item.id)}
          >
            <ScreenIcon id={item.id} />
            <span>{item.label}</span>
            <ArrowIcon size={18} />
          </button>
        ))}
      </div>
      <div className="p-card p-rows">
        <label className="p-row">
          <span>Hold all sending</span>
          <span className="p-switch">
            <input
              type="checkbox"
              role="switch"
              aria-checked={paused}
              checked={paused}
              onChange={(event) => onPaused(event.target.checked)}
            />
            <span />
          </span>
        </label>
      </div>
      <div className="p-card">
        <fieldset className="p-seg">
          <legend className="g-vh">Appearance</legend>
          {THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={theme === item.id}
              onClick={() => onTheme(item.id)}
            >
              {item.label}
            </button>
          ))}
        </fieldset>
      </div>
    </>
  )
}

/** The other screens, until their modules exist: one line, one picture. */
function Elsewhere({ screen }: { screen: Exclude<ScreenId, "today"> }) {
  const copy = SCREEN_EMPTY[screen]
  return (
    <section className="g-else">
      <div className="g-else-art" aria-hidden="true">
        <ScreenIcon id={screen} size={52} />
      </div>
      <p className="g-else-line">{copy.line}</p>
      <p className="g-else-body">{copy.body}</p>
    </section>
  )
}
