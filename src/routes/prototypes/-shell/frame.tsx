// DN-12 run 1: the frame around every screen. Three answers for wide
// screens (Rail, Sidebar, Dock); below 1024px all three are DN-11's phone
// layout. Every screen and state here is shared, so the variants differ only
// in how you move around. Today is DN-11's approved content, unchanged.
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react"
import { Content, type Phase } from "./content"
import { DRAFTS, REPLIES, TABS, type Draft, type TabId } from "./data"
import { ActionIcon, TabIcon, UiIcon, type UiName } from "./icons"
import {
  Badge,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./parts"
import { Sheet, type Editing } from "./sheet"
import {
  claimed,
  opened,
  SubPageContext,
  type Claim,
  type Claims,
  type Sub,
} from "./subpage"
import { LOAD_MS, useScrollLinked } from "./stage"
import { Toaster, toast } from "./toast"
import type { Theme } from "./types"
import { Wallpaper } from "./wallpaper"

export type Nav = "rail" | "sidebar" | "dock" | "columns"
export type NetState = "live" | "loading" | "offline" | "error"
export type MoreId =
  | "settings"
  | "sessions"
  | "notifications"
  | "jobs"
  | "costs"
  | "engine"
export type Screen = TabId | "more" | MoreId | "missing"

type MoreItem = {
  id: MoreId
  label: string
  hint: string
  icon: UiName
  /** What the page would tell you at a glance, on the row's right (the
   *  owner, 2026-12-15Z). Sample values; "bad" ones need you. */
  value?: string
  tone?: "bad"
}

export const MORE: { group: string; items: MoreItem[] }[] = [
  {
    group: "Account",
    items: [
      {
        id: "settings",
        label: "Settings",
        hint: "Your details, offers, goals and hours",
        icon: "settings",
      },
      {
        id: "sessions",
        label: "Sign-in and devices",
        hint: "Passkeys, password, and where you are signed in",
        icon: "devices",
        value: "2 devices",
      },
      {
        id: "notifications",
        label: "Notifications",
        hint: "What reaches your phone, and when",
        icon: "bell",
        value: "On",
      },
    ],
  },
  {
    group: "Engine",
    items: [
      {
        id: "jobs",
        label: "Jobs",
        hint: "Searches, audits and sends running in the background",
        icon: "jobs",
        value: "2 failed",
        tone: "bad",
      },
      {
        id: "costs",
        label: "Costs",
        hint: "What the AI and services cost, against your cap",
        icon: "costs",
        value: "$23.40 of $60",
      },
    ],
  },
]
const MORE_ITEMS = MORE.flatMap((group) => group.items)

/** DN-12 run 4, variant Engine: one More item in place of Jobs and Costs. */
const ENGINE_ITEM: MoreItem = {
  id: "engine",
  label: "Engine",
  hint: "What runs in the background, and what it costs",
  icon: "jobs",
  value: "2 need you",
  tone: "bad",
}
const ALL_ITEMS = [...MORE_ITEMS, ENGINE_ITEM]
function moreGroups(engine: boolean) {
  if (!engine) return MORE
  return MORE.map((group) =>
    group.group === "Engine" ? { ...group, items: [ENGINE_ITEM] } : group
  )
}

export const COMING: { label: string; hint: string; icon: UiName }[] = [
  {
    label: "Proof pages",
    hint: "Public write-ups of finished work",
    icon: "proof",
  },
  {
    label: "Public audit",
    hint: "A free site check anyone can run",
    icon: "audit",
  },
]

/** Which prototype run designs each More page. */
const RUN: Record<MoreId, number> = {
  settings: 3,
  sessions: 3,
  notifications: 3,
  jobs: 4,
  costs: 4,
  engine: 4,
}

const EMPTY: Record<
  Exclude<TabId, "today">,
  { title: string; text: string }
> = {
  leads: {
    title: "No leads yet",
    text: "Businesses the engine finds land here with their audit and score, after its first search.",
  },
  approve: {
    title: "Nothing to approve",
    text: "The engine writes a draft for each good lead, and it waits here until you say yes.",
  },
  inbox: {
    title: "No replies yet",
    text: "Replies to your emails arrive here, newest first, once the first draft goes out.",
  },
  deals: {
    title: "No deals yet",
    text: "When a lead says yes, its deal, invoice and payment are tracked here.",
  },
}

/** Made up, in the shape of a real one (a UUIDv7). */
const REQUEST_ID = "0193c4e2-5b1a-7f3d-8e21-4a6b9c0d7e15"
const LOADED_AT = "14:05"

function isTab(screen: Screen): screen is TabId {
  return TABS.some((tab) => tab.id === screen)
}
function isMore(screen: Screen): screen is MoreId {
  return ALL_ITEMS.some((item) => item.id === screen)
}
function titleOf(screen: Screen): string {
  if (isTab(screen)) return TABS.find((tab) => tab.id === screen)?.label ?? ""
  if (isMore(screen))
    return ALL_ITEMS.find((item) => item.id === screen)?.label ?? ""
  return screen === "more" ? "More" : "Page not found"
}

/** Offline and back online. The state param starts it; the browser's own
 *  online and offline events move it, so airplane mode works on the phone. */
function useConnection(startOffline: boolean) {
  const [mode, setMode] = useState<"idle" | "offline" | "back">(
    startOffline ? "offline" : "idle"
  )
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const offline = () => {
      clearTimeout(timer)
      setMode("offline")
    }
    const online = () => {
      setMode((now) => (now === "offline" ? "back" : now))
      clearTimeout(timer)
      timer = setTimeout(() => setMode("idle"), 3000)
    }
    window.addEventListener("offline", offline)
    window.addEventListener("online", online)
    const retry = () => {
      if (navigator.onLine) online()
    }
    window.addEventListener("f-retry", retry)
    return () => {
      window.removeEventListener("offline", offline)
      window.removeEventListener("online", online)
      window.removeEventListener("f-retry", retry)
      clearTimeout(timer)
    }
  }, [])
  return mode
}

export function Frame({
  nav,
  theme,
  state,
  screen,
  onScreen,
  page,
  engine = false,
}: {
  nav: Nav
  theme: Theme
  state: NetState
  screen: Screen
  onScreen: (screen: Screen) => void
  /** Run 4's Engine variant: More lists Engine instead of Jobs and Costs. */
  engine?: boolean
  /** A More page designed by a later run (run 3: the account pages). It
   *  replaces the placeholder, and the page's title shows. */
  page?: ReactNode
}) {
  const wall = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // Pages below a More page name themselves in the bar (./subpage.tsx).
  // They nest (Engine > Jobs > a run), so claims stack and the newest
  // shows; closing one gives the bar back to the page under it.
  const [claims, setClaims] = useState<Claims>([])
  const [claim] = useState<Claim>(() => (owner: object, next: Sub | null) => {
    setClaims((held) => claimed(held, owner, next))
  })
  const sub = claims.at(-1)?.sub ?? null
  // A page you open starts at its top with focus on its name in the bar.
  // Closing one leaves focus to the page below (it puts it back on the row
  // you came from). A page open on first load moves nothing, like the
  // screen itself: only after you click or type.
  const touched = useRef(false)
  useEffect(() => {
    const touch = () => {
      touched.current = true
    }
    // A screen reader in browse mode may send only a click.
    const kinds = ["pointerdown", "keydown", "click"] as const
    for (const kind of kinds)
      window.addEventListener(kind, touch, { capture: true, once: true })
    return () => {
      for (const kind of kinds)
        window.removeEventListener(kind, touch, { capture: true })
    }
  }, [])
  const shownOwners = useRef<readonly object[]>([])
  useEffect(() => {
    const isOpening = opened(shownOwners.current, claims)
    shownOwners.current = claims.map((item) => item.owner)
    if (!isOpening || !touched.current) return
    window.scrollTo({ top: 0 })
    heading.current?.focus()
  }, [claims])
  useScrollLinked(header)
  const net = useConnection(state === "offline")
  const offline = net === "offline"
  const [today, setToday] = useState<Phase | "error">(
    state === "error" ? "error" : state === "offline" ? "live" : "loading"
  )
  const [attempt, setAttempt] = useState(state === "live" ? 1 : 0)
  useEffect(() => {
    if (attempt === 0) return
    const timer = setTimeout(() => setToday("live"), LOAD_MS)
    return () => clearTimeout(timer)
  }, [attempt])
  const [sent, setSent] = useState<readonly string[]>([])
  // Set once you change screen: content no longer rises in (instant tabs).
  const [still, setStill] = useState(false)
  const go = (next: Screen) => {
    setStill(true)
    onScreen(next)
  }
  const [editing, setEditing] = useState<Editing | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)

  // A screen opened from inside the page (a More row, Retry, Go to Today)
  // takes the focused element away: focus goes to the new screen's heading.
  // Not on first load: the screen it opened on is remembered (a ref, so
  // React's dev double-run of effects doesn't count as a change).
  const shownScreen = useRef(screen)
  useEffect(() => {
    if (shownScreen.current === screen) return
    shownScreen.current = screen
    if (document.activeElement === document.body) heading.current?.focus()
  }, [screen])

  const loaded = today === "live"
  const waiting = loaded ? DRAFTS.length - sent.length : 0
  const replies = loaded ? REPLIES.length : 0
  const send = (draft: Draft) => {
    setSent((list) => [...list, draft.id])
    const id = toast.add({
      title: `Sending to ${draft.contact}`,
      actionProps: {
        children: "Undo",
        "aria-label": `Undo, keep the draft to ${draft.contact}`,
        onClick: () => {
          setSent((list) => list.filter((item) => item !== draft.id))
          toast.close(id)
        },
      },
    })
  }
  const counts = { waiting, replies }

  return (
    <Toaster container={wall}>
      <div
        ref={wall}
        className={`wall wall-type-a glass accent-3 f-frame f-v-${nav}`}
        data-theme={theme}
      >
        <a className="f-skip" href="#main">
          Skip to content
        </a>
        <Wallpaper theme={theme} />
        <header className="s-top" ref={header}>
          <TopRow
            screen={screen}
            offline={offline}
            onScreen={go}
            sub={sub}
            titleRef={heading}
          />
        </header>
        <main
          className="s-main"
          id="main"
          tabIndex={-1}
          data-still={still ? "" : undefined}
        >
          {inBar(screen) ? null : (
            <h1 className="s-vh" ref={heading} tabIndex={-1}>
              {titleOf(screen)}
            </h1>
          )}
          {page ? (
            <SubPageContext value={claim}>{page}</SubPageContext>
          ) : (
            <Body
              screen={screen}
              today={state === "loading" ? "loading" : today}
              offline={offline}
              sent={sent}
              onSend={send}
              onEdit={(draft) => {
                setEditing({ draft, n: (editing?.n ?? 0) + 1 })
                setSheetOpen(true)
              }}
              onRetry={() => {
                setStill(false)
                setToday("loading")
                setAttempt((count) => count + 1)
              }}
              onScreen={go}
              engine={engine}
            />
          )}
        </main>
        <PhoneTabs screen={screen} waiting={waiting} onScreen={go} />
        {nav === "rail" ? (
          <Rail screen={screen} counts={counts} onScreen={go} />
        ) : null}
        {nav === "sidebar" || nav === "columns" ? (
          <Sidebar
            screen={screen}
            counts={counts}
            onScreen={go}
            engine={engine}
          />
        ) : null}
        {nav === "dock" ? (
          <Dock screen={screen} waiting={waiting} onScreen={go} />
        ) : null}
        <NetBar mode={net} />
        <Sheet
          look="b"
          editing={editing}
          open={sheetOpen}
          onOpenChange={setSheetOpen}
          onSend={send}
          container={wall}
        />
      </div>
    </Toaster>
  )
}

type Go = (screen: Screen) => void

function Round({
  label,
  icon,
  onClick,
  disabledBy,
  className = "",
}: {
  label: string
  icon: "plus" | "list"
  onClick?: () => void
  disabledBy?: string
  className?: string
}) {
  return (
    <button
      type="button"
      className={`s-round s-frost ${className}`}
      aria-label={label}
      aria-disabled={disabledBy ? true : undefined}
      aria-describedby={disabledBy}
      onClick={disabledBy ? undefined : onClick}
    >
      <ActionIcon name={icon} />
    </button>
  )
}

/** Pages under More (and More itself) name themselves in the top bar,
 *  beside the way back: one glass capsule, "← Jobs". The five tabs keep
 *  their own headers. */
function inBar(screen: Screen) {
  return screen === "more" || isMore(screen)
}

/** The top row: Today keeps DN-11's Add and More; the empty tabs show no
 *  controls until their modules give them something to act on; the pages
 *  under More have a way back, with their title beside it. */
function TopRow({
  screen,
  offline,
  onScreen,
  sub,
  titleRef,
}: {
  screen: Screen
  offline: boolean
  onScreen: Go
  sub: Sub | null
  titleRef: RefObject<HTMLHeadingElement | null>
}) {
  if (inBar(screen)) {
    const parent = screen === "more" ? "today" : "more"
    const backTo = sub ? sub.backTo : titleOf(parent)
    const back = sub ? sub.onBack : () => onScreen(parent)
    return (
      <div className="s-row-top f-bar-row" key={screen}>
        <div className="f-bar s-frost">
          <button
            type="button"
            className="f-bar-back"
            aria-label={`Back to ${backTo}`}
            onClick={back}
          >
            <UiIcon name="back" />
          </button>
          <h1 className="f-bar-title" ref={titleRef} tabIndex={-1}>
            {sub ? sub.title : titleOf(screen)}
          </h1>
        </div>
      </div>
    )
  }
  let left = <span />
  let right = <span />
  if (screen === "today") {
    left = (
      <Round
        label="Add"
        icon="plus"
        disabledBy={offline ? "f-net-text" : undefined}
      />
    )
    right = (
      <Round
        label="More"
        icon="list"
        className="f-phone-only"
        onClick={() => onScreen("more")}
      />
    )
  }
  return (
    <div className="s-row-top" key={screen}>
      {left}
      <div className="s-mid" />
      {right}
    </div>
  )
}

function Body({
  screen,
  today,
  offline,
  sent,
  onSend,
  onEdit,
  onRetry,
  onScreen,
  engine,
}: {
  screen: Screen
  today: Phase | "error"
  offline: boolean
  sent: readonly string[]
  onSend: (draft: Draft) => void
  onEdit: (draft: Draft) => void
  onRetry: () => void
  onScreen: Go
  engine: boolean
}) {
  if (screen === "today") {
    if (today === "error") return <LoadError onRetry={onRetry} />
    return (
      <Content
        layout="list"
        phase={today}
        sent={sent}
        onSend={onSend}
        onEdit={onEdit}
        offline={offline}
      />
    )
  }
  if (isTab(screen)) {
    const copy = EMPTY[screen]
    return (
      <Whole>
        <EmptyMedia>
          <TabIcon id={screen} on={false} />
        </EmptyMedia>
        <EmptyTitle>{copy.title}</EmptyTitle>
        <EmptyDescription>{copy.text}</EmptyDescription>
      </Whole>
    )
  }
  if (screen === "more") return <MoreHub onScreen={onScreen} engine={engine} />
  if (isMore(screen)) {
    const item = ALL_ITEMS.find((entry) => entry.id === screen)
    return (
      <Whole>
        <EmptyMedia>{item ? <UiIcon name={item.icon} /> : null}</EmptyMedia>
        <EmptyTitle>{item?.label}</EmptyTitle>
        <EmptyDescription>
          {item?.hint}. Its screen is designed in DN-12 run {RUN[screen]}.
        </EmptyDescription>
      </Whole>
    )
  }
  return (
    <Whole
      action={
        <button
          type="button"
          className="s-btn s-btn-main"
          onClick={() => onScreen("today")}
        >
          Go to Today
        </button>
      }
    >
      <EmptyMedia>
        <UiIcon name="lost" />
      </EmptyMedia>
      <EmptyTitle>This page doesn&rsquo;t exist</EmptyTitle>
      <EmptyDescription>
        The link may be old or mistyped. Nothing else is affected.
      </EmptyDescription>
    </Whole>
  )
}

/** One centred card that fills a screen: an empty tab, a page still to be
 *  designed, not found. */
function Whole({
  children,
  action,
}: {
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <div className="s-content">
      <Empty className="s-block s-frost s-empty-page">
        <EmptyHeader>{children}</EmptyHeader>
        {action ? <EmptyContent>{action}</EmptyContent> : null}
      </Empty>
    </div>
  )
}

function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="s-content">
      <Empty className="s-block s-frost s-empty-page f-error">
        <EmptyHeader>
          <EmptyMedia>
            <UiIcon name="error" />
          </EmptyMedia>
          <EmptyTitle>Today didn&rsquo;t load</EmptyTitle>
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
            Request id <span className="f-id">{REQUEST_ID}</span>
          </p>
        </EmptyContent>
      </Empty>
    </div>
  )
}

function MoreHub({ onScreen, engine }: { onScreen: Go; engine: boolean }) {
  return (
    <div className="s-content">
      {moreGroups(engine).map((group) => (
        <section
          key={group.group}
          className="s-block s-frost f-list"
          aria-labelledby={`more-${group.group}`}
        >
          <h2 className="t-meta s-group-head" id={`more-${group.group}`}>
            {group.group}
          </h2>
          <ul>
            {group.items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="f-row"
                  onClick={() => onScreen(item.id)}
                >
                  <span className="f-row-icon" aria-hidden="true">
                    <UiIcon name={item.icon} />
                  </span>
                  <span className="f-row-label">{item.label}</span>
                  {item.value ? (
                    <span className="f-row-value" data-tone={item.tone}>
                      {item.value}
                    </span>
                  ) : null}
                  <span className="f-row-go" aria-hidden="true">
                    <UiIcon name="chevron" size={20} />
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <section className="s-block s-frost f-list" aria-labelledby="more-coming">
        <h2 className="t-meta s-group-head" id="more-coming">
          Coming later
        </h2>
        <ul>
          {COMING.map((item) => (
            <li key={item.label} className="f-row f-row-off">
              <span className="f-row-icon" aria-hidden="true">
                <UiIcon name={item.icon} />
              </span>
              <span className="f-row-label">{item.label}</span>
              <Badge variant="outline">Coming</Badge>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

/** Offline, then back online: one calm bar. The live region is always in
 *  the page so a screen reader hears each change (role="status"). */
function NetBar({ mode }: { mode: "idle" | "offline" | "back" }) {
  // The words stay while the bar fades out, then go.
  const [shown, setShown] = useState(mode)
  if (mode !== "idle" && mode !== shown) setShown(mode)
  return (
    <div
      className="f-net"
      data-mode={mode}
      onTransitionEnd={(event) => {
        if (mode === "idle" && event.propertyName === "opacity")
          setShown("idle")
      }}
    >
      <output className="f-net-text" id="f-net-text">
        {shown === "offline" ? (
          <>
            <UiIcon name="offline" size={20} />
            <span className="f-net-words">
              <strong>Offline.</strong> Showing what was loaded at {LOADED_AT}.
            </span>
          </>
        ) : null}
        {shown === "back" ? (
          <>
            <UiIcon name="online" size={20} />
            <span>Back online.</span>
          </>
        ) : null}
      </output>
      {mode === "offline" ? (
        <button
          type="button"
          className="f-net-try"
          onClick={() => window.dispatchEvent(new Event("f-retry"))}
        >
          Try now
        </button>
      ) : null}
    </div>
  )
}

/** Below 1024px: DN-11's tab bar. The pages under More belong to Today, so
 *  Today stays chosen there; on a wrong URL no tab is. */
function tabIndexOf(screen: Screen): number | "none" {
  if (screen === "more" || isMore(screen)) return 0
  const at = TABS.findIndex((tab) => tab.id === screen)
  return at === -1 ? "none" : at
}

function PhoneTabs({
  screen,
  waiting,
  onScreen,
}: {
  screen: Screen
  waiting: number
  onScreen: Go
}) {
  const at = tabIndexOf(screen)
  return (
    <nav className="s-tabs s-frost f-phone-only" aria-label="Main" data-at={at}>
      {TABS.map((item, index) => {
        const count = item.id === "approve" ? waiting : 0
        return (
          <button
            key={item.id}
            type="button"
            className="s-tab"
            aria-label={
              count > 0 ? `${item.label}, ${count} waiting` : item.label
            }
            aria-current={at === index ? "page" : undefined}
            onClick={() => onScreen(item.id)}
          >
            <TabIcon id={item.id} on={false} />
            {count > 0 ? (
              <span className="s-badge" aria-hidden="true">
                {count}
              </span>
            ) : null}
          </button>
        )
      })}
      <div className="s-sel s-lens" aria-hidden="true">
        {TABS.map((item) => (
          <span key={item.id}>
            <TabIcon id={item.id} on />
          </span>
        ))}
      </div>
    </nav>
  )
}

type Counts = { waiting: number; replies: number }

/** On wide screens the More pages are part of the navigation, so the one
 *  you are on is chosen; the More hub itself is chosen for More. */
function wideCurrent(screen: Screen): Screen | "none" {
  return screen === "missing" ? "none" : screen
}

/** 1 Rail: a narrow icon rail with labels, More at its foot. */
function Rail({
  screen,
  counts,
  onScreen,
}: {
  screen: Screen
  counts: Counts
  onScreen: Go
}) {
  const current = wideCurrent(screen)
  const moreOn = current === "more" || isMore(screen)
  return (
    <nav className="f-rail f-solid f-wide-only" aria-label="Main">
      <ul>
        {TABS.map((item) => {
          const on = current === item.id
          const count = item.id === "approve" ? counts.waiting : 0
          return (
            <li key={item.id}>
              <button
                type="button"
                className="f-rail-item"
                aria-current={on ? "page" : undefined}
                onClick={() => onScreen(item.id)}
              >
                <span className={`f-rail-pill${on ? " f-on" : ""}`}>
                  <TabIcon id={item.id} on={on} />
                  {count > 0 ? (
                    <span className="s-badge" aria-hidden="true">
                      {count}
                    </span>
                  ) : null}
                </span>
                <span className="f-rail-label">{item.label}</span>
                {count > 0 ? (
                  <span className="s-vh">, {count} waiting</span>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
      <ul className="f-rail-end">
        <li>
          <button
            type="button"
            className="f-rail-item"
            aria-current={moreOn ? "page" : undefined}
            onClick={() => onScreen("more")}
          >
            <span className={`f-rail-pill${moreOn ? " f-on" : ""}`}>
              <ActionIcon name="list" />
            </span>
            <span className="f-rail-label">More</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}

/** 2 Sidebar: labels, live counts, and More's pages listed in the open. */
function Sidebar({
  screen,
  counts,
  onScreen,
  engine = false,
}: {
  screen: Screen
  counts: Counts
  onScreen: Go
  engine?: boolean
}) {
  // In the Engine variant, Jobs and Costs are pages inside Engine.
  const current =
    engine && (screen === "jobs" || screen === "costs")
      ? "engine"
      : wideCurrent(screen)
  return (
    <nav className="f-side f-solid f-wide-only" aria-label="Main">
      <ul>
        {TABS.map((item) => {
          const on = current === item.id
          const count =
            item.id === "approve"
              ? counts.waiting
              : item.id === "inbox"
                ? counts.replies
                : 0
          const what = item.id === "approve" ? "waiting" : "new"
          return (
            <li key={item.id}>
              <button
                type="button"
                className={`f-side-item${on ? " f-on" : ""}`}
                aria-current={on ? "page" : undefined}
                onClick={() => onScreen(item.id)}
              >
                <TabIcon id={item.id} on={on} />
                <span className="f-side-label">{item.label}</span>
                {count > 0 ? (
                  <>
                    <span className="s-vh">
                      , {count} {what}
                    </span>
                    <span
                      className="f-side-count"
                      data-urgent={item.id === "approve" ? "" : undefined}
                      aria-hidden="true"
                    >
                      {count}
                    </span>
                  </>
                ) : null}
              </button>
            </li>
          )
        })}
      </ul>
      <h2 className="t-meta f-side-head">More</h2>
      <ul>
        {moreGroups(engine)
          .flatMap((group) => group.items)
          .map((item) => {
            const on = current === item.id
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className={`f-side-item f-side-small${on ? " f-on" : ""}`}
                  aria-current={on ? "page" : undefined}
                  onClick={() => onScreen(item.id)}
                >
                  <UiIcon name={item.icon} size={20} />
                  <span className="f-side-label">{item.label}</span>
                </button>
              </li>
            )
          })}
        {COMING.map((item) => (
          <li key={item.label} className="f-side-item f-side-small f-off">
            <UiIcon name={item.icon} size={20} />
            <span className="f-side-label">{item.label}</span>
            <Badge variant="outline">Coming</Badge>
          </li>
        ))}
      </ul>
    </nav>
  )
}

/** 3 Dock: the phone's tab bar, stood upright on the left edge, with More
 *  below a line. The lens slides as it does on the phone. */
function Dock({
  screen,
  waiting,
  onScreen,
}: {
  screen: Screen
  waiting: number
  onScreen: Go
}) {
  const current = wideCurrent(screen)
  const moreOn = current === "more" || isMore(screen)
  const tab = TABS.findIndex((item) => item.id === current)
  const at = moreOn ? 5 : tab === -1 ? "none" : tab
  return (
    <nav className="f-dock s-frost f-wide-only" aria-label="Main" data-at={at}>
      {TABS.map((item, index) => {
        const count = item.id === "approve" ? waiting : 0
        return (
          <button
            key={item.id}
            type="button"
            className="s-tab"
            aria-label={
              count > 0 ? `${item.label}, ${count} waiting` : item.label
            }
            aria-current={at === index ? "page" : undefined}
            onClick={() => onScreen(item.id)}
          >
            <TabIcon id={item.id} on={false} />
            {count > 0 ? (
              <span className="s-badge" aria-hidden="true">
                {count}
              </span>
            ) : null}
          </button>
        )
      })}
      <span className="f-dock-line" aria-hidden="true" />
      <button
        type="button"
        className="s-tab"
        aria-label="More"
        aria-current={moreOn ? "page" : undefined}
        onClick={() => onScreen("more")}
      >
        <ActionIcon name="list" />
      </button>
      <div className="s-sel s-lens f-dock-sel" aria-hidden="true">
        {TABS.map((item) => (
          <span key={item.id}>
            <TabIcon id={item.id} on />
          </span>
        ))}
        <span className="f-dock-line" />
        <span>
          <ActionIcon name="list" />
        </span>
      </div>
    </nav>
  )
}
