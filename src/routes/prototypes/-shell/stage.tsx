// DN-11 prototype, step 6: buttons. Wallpaper, type, accent, glass, tab
// bar, top row and switch are decided. The four options are four ways to
// draw a draft's Send and Edit (stage.css, .btn-a to -d). It opens on
// Approve, where those buttons do their work.
import { useEffect, useRef, useState, type RefObject } from "react"
import {
  DRAFTS,
  EARNINGS,
  LEAD,
  REPLIES,
  TABS,
  formatCents,
  type TabId,
} from "./data"
import { ActionIcon, TabIcon, type ActionName } from "./icons"
import type { Accent, Theme, VariantProps } from "./types"
import { Wallpaper } from "./wallpaper"

type Btn = "a" | "b" | "c" | "d"

type Action = { label: string; icon: ActionName }
type Middle =
  | { kind: "search"; label: string }
  | { kind: "switch"; label: string; options: [string, string] }

/** The top row of each page. The positions never move: a page without a
 *  left button or a middle control leaves that place empty. */
const TOP: Record<TabId, { left?: Action; middle?: Middle; right: Action }> = {
  today: {
    left: { label: "Add", icon: "plus" },
    right: { label: "More", icon: "list" },
  },
  leads: {
    left: { label: "Add a lead", icon: "plus" },
    middle: { kind: "search", label: "Search leads" },
    right: { label: "Filter leads", icon: "filter" },
  },
  approve: {
    middle: {
      kind: "switch",
      label: "Show",
      options: ["Drafts", "Follow-ups"],
    },
    right: { label: "Hold all sending", icon: "pause" },
  },
  inbox: {
    middle: { kind: "switch", label: "Show", options: ["New", "All"] },
    right: { label: "Filter replies", icon: "filter" },
  },
  deals: {
    left: { label: "New invoice", icon: "receipt" },
    right: { label: "Earnings report", icon: "chart" },
  },
}

/** The two-way switch (step 5b, B Lilac): the chosen side is the accent;
 *  the fill and its labels are one clipped layer. */
function Switch({
  label,
  options,
}: {
  label: string
  options: [string, string]
}) {
  const [on, setOn] = useState(0)
  return (
    <fieldset className="s-ctl s-switch s-frost" data-at={on}>
      <legend className="s-vh">{label}</legend>
      <span className="s-fill" aria-hidden="true">
        <span>{options[0]}</span>
        <span>{options[1]}</span>
      </span>
      {options.map((text, index) => (
        <button
          key={text}
          type="button"
          aria-pressed={on === index}
          onClick={() => setOn(index)}
        >
          {text}
        </button>
      ))}
    </fieldset>
  )
}

/** A draft's two actions, drawn four ways. */
function Actions({ btn }: { btn: Btn }) {
  if (btn === "c") {
    return (
      <div className="s-actions s-actions-wide">
        <button type="button" className="s-btn s-btn-main">
          Send
        </button>
        <button type="button" className="s-round s-btn-quiet" aria-label="Edit">
          <ActionIcon name="pencil" />
        </button>
      </div>
    )
  }
  const icons = btn === "d"
  return (
    <div className="s-actions">
      <button type="button" className="s-btn s-btn-main">
        {icons ? <ActionIcon name="send" /> : null}
        Send
      </button>
      <button
        type="button"
        className={`s-btn ${btn === "b" ? "s-btn-glass" : "s-btn-quiet"}`}
      >
        {icons ? <ActionIcon name="pencil" /> : null}
        Edit
      </button>
    </div>
  )
}

/** D: the row is tied to the scroll, as Instagram's is. Scrolling down
 *  pushes it up by exactly as much as the page moved, scrolling up pulls it
 *  back the same way, and when the scroll ends it settles fully in or fully
 *  out. Written straight to the element's style (CSSOM), never through
 *  React state, so it moves in the same frame as the page. */
function useScrollLinked(row: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = row.current
    if (!el) return
    const height = el.offsetTop + el.offsetHeight + 8
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)")
    let offset = 0
    let last = window.scrollY
    // Browsers without scrollend settle 150ms after the last scroll.
    const hasScrollEnd = "onscrollend" in window
    let timer: ReturnType<typeof setTimeout> | undefined
    const place = (settle: boolean) => {
      el.style.transition =
        settle && !reduce.matches
          ? "translate 220ms cubic-bezier(0.23, 1, 0.32, 1)"
          : "none"
      el.style.translate = `0 ${-offset}px`
    }
    const settle = () => {
      const y = window.scrollY
      offset = offset > height / 2 && y > height ? height : 0
      place(true)
    }
    const onScroll = () => {
      const y = window.scrollY
      offset = Math.min(Math.max(offset + y - last, 0), height, Math.max(y, 0))
      last = y
      place(false)
      if (!hasScrollEnd) {
        clearTimeout(timer)
        timer = setTimeout(settle, 150)
      }
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("scrollend", settle)
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("scrollend", settle)
      clearTimeout(timer)
      el.style.translate = ""
      el.style.transition = ""
    }
  }, [row])
}

function Stage({
  btn,
  theme,
  accent,
}: {
  btn: Btn
  theme: Theme
  accent: Accent
}) {
  const [tab, setTab] = useState<TabId>("approve")
  const header = useRef<HTMLElement>(null)
  useScrollLinked(header)
  const at = TABS.findIndex((item) => item.id === tab)
  const row = TOP[tab]
  const [first, ...rest] = DRAFTS
  const [reply, ...moreReplies] = REPLIES
  const waiting = DRAFTS.length
  return (
    <div
      className={`wall wall-type-a glass btn-${btn} accent-${accent}`}
      data-theme={theme}
    >
      <Wallpaper theme={theme} />
      <header className="s-top" ref={header}>
        <div className="s-row-top" key={tab}>
          {row.left ? (
            <button
              type="button"
              className="s-round s-frost"
              aria-label={row.left.label}
            >
              <ActionIcon name={row.left.icon} />
            </button>
          ) : (
            <span />
          )}
          <div className="s-mid">
            {row.middle?.kind === "search" ? (
              <label className="s-ctl s-search s-frost">
                <ActionIcon name="search" />
                <input
                  type="search"
                  placeholder={row.middle.label}
                  aria-label={row.middle.label}
                />
              </label>
            ) : null}
            {row.middle?.kind === "switch" ? (
              <Switch label={row.middle.label} options={row.middle.options} />
            ) : null}
          </div>
          <button
            type="button"
            className="s-round s-frost"
            aria-label={row.right.label}
          >
            <ActionIcon name={row.right.icon} />
          </button>
        </div>
      </header>
      <main className="s-main">
        <h1 className="s-vh">Sample content</h1>
        {first ? (
          <article className="s-block s-frost">
            <p className="t-meta">Next draft</p>
            <h2 className="t-head">
              {first.contact} · {first.company}
            </h2>
            <p className="t-body t-lead">{first.subject}</p>
            <p className="t-body t-two">{first.preview}</p>
            <Actions btn={btn} />
          </article>
        ) : null}
        {reply ? (
          <article className="s-block s-frost">
            <p className="t-meta">
              Reply · {reply.name}, {reply.company}
            </p>
            <p className="t-body">{reply.snippet}</p>
          </article>
        ) : null}
        <article className="s-block s-frost s-row">
          <div>
            <h2 className="t-head">{LEAD.name}</h2>
            <p className="t-meta">
              {LEAD.kind} · {LEAD.place}
            </p>
          </div>
          <p className="s-score">
            <span className="t-score">{LEAD.score}</span>
            <span className="t-meta">audit score</span>
          </p>
        </article>
        <article className="s-block s-frost">
          <p className="t-meta">This month</p>
          <p className="t-hero">{formatCents(EARNINGS.totalCents)}</p>
          <p className="t-meta">
            {EARNINGS.paid} paid, {EARNINGS.due} due
          </p>
        </article>
        {rest.map((draft) => (
          <article key={draft.id} className="s-block s-frost">
            <p className="t-meta">Draft · {draft.company}</p>
            <p className="t-body t-lead">{draft.subject}</p>
            <p className="t-body t-two">{draft.preview}</p>
            <Actions btn={btn} />
          </article>
        ))}
        {moreReplies.map((item) => (
          <article key={item.id} className="s-block s-frost">
            <p className="t-meta">
              Reply · {item.name}, {item.company}
            </p>
            <p className="t-body">{item.snippet}</p>
          </article>
        ))}
      </main>
      <nav className="s-tabs s-frost" aria-label="Main" data-at={at}>
        {TABS.map((item) => {
          const count = item.id === "approve" ? waiting : 0
          return (
            <button
              key={item.id}
              type="button"
              className="s-tab"
              aria-label={
                count > 0 ? `${item.label}, ${count} waiting` : item.label
              }
              aria-current={tab === item.id ? "page" : undefined}
              onClick={() => setTab(item.id)}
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
    </div>
  )
}

export function ButtonA({ theme, accent }: VariantProps) {
  return <Stage btn="a" theme={theme} accent={accent} />
}
export function ButtonB({ theme, accent }: VariantProps) {
  return <Stage btn="b" theme={theme} accent={accent} />
}
export function ButtonC({ theme, accent }: VariantProps) {
  return <Stage btn="c" theme={theme} accent={accent} />
}
export function ButtonD({ theme, accent }: VariantProps) {
  return <Stage btn="d" theme={theme} accent={accent} />
}
