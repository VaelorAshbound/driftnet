// DN-11 prototype, step 5: the top row. Wallpaper, type, accent, glass and
// tab bar are decided. Each page has its own top row (TOP below: a left
// button, an optional middle control, a right button); the four options
// differ in how that row sits on the screen (stage.css, .top-a to -d).
import { useEffect, useState } from "react"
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

type Top = "a" | "b" | "c" | "d"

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

function Switch({
  label,
  options,
  glass,
}: {
  label: string
  options: [string, string]
  glass: string
}) {
  const [on, setOn] = useState(0)
  return (
    <fieldset className={`s-ctl s-switch${glass}`} data-at={on}>
      <legend className="s-vh">{label}</legend>
      <span className="s-thumb s-lens" aria-hidden="true" />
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

/** D: the row slides away while you scroll down and comes back the moment
 *  you scroll up. */
function useHiding(enabled: boolean) {
  const [hidden, setHidden] = useState(false)
  useEffect(() => {
    if (!enabled) return
    let last = window.scrollY
    const onScroll = () => {
      const y = window.scrollY
      if (y > last + 4 && y > 48) setHidden(true)
      else if (y < last - 4) setHidden(false)
      last = y
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [enabled])
  return enabled && hidden
}

function Stage({
  top,
  theme,
  accent,
}: {
  top: Top
  theme: Theme
  accent: Accent
}) {
  const [tab, setTab] = useState<TabId>("today")
  const hidden = useHiding(top === "d")
  const at = TABS.findIndex((item) => item.id === tab)
  const row = TOP[tab]
  // Which surfaces are glass: B puts the whole row on one capsule, C leaves
  // the corner buttons bare on a blurred band.
  const roundGlass = top === "a" || top === "d" ? " s-frost" : ""
  const ctlGlass = top === "b" ? " s-inset" : " s-frost"
  const [first, ...rest] = DRAFTS
  const [reply, ...moreReplies] = REPLIES
  const waiting = DRAFTS.length
  return (
    <div
      className={`wall wall-type-a glass top-${top} accent-${accent}`}
      data-theme={theme}
    >
      <Wallpaper theme={theme} />
      {top === "c" ? <div className="s-band" aria-hidden="true" /> : null}
      <header
        className={`s-top${top === "b" ? " s-frost" : ""}`}
        data-hidden={hidden ? "" : undefined}
      >
        <div className="s-row-top" key={tab}>
          {row.left ? (
            <button
              type="button"
              className={`s-round${roundGlass}`}
              aria-label={row.left.label}
            >
              <ActionIcon name={row.left.icon} />
            </button>
          ) : (
            <span />
          )}
          <div className="s-mid">
            {row.middle?.kind === "search" ? (
              <label className={`s-ctl s-search${ctlGlass}`}>
                <ActionIcon name="search" />
                <input
                  type="search"
                  placeholder={row.middle.label}
                  aria-label={row.middle.label}
                />
              </label>
            ) : null}
            {row.middle?.kind === "switch" ? (
              <Switch
                label={row.middle.label}
                options={row.middle.options}
                glass={ctlGlass}
              />
            ) : null}
          </div>
          <button
            type="button"
            className={`s-round${roundGlass}`}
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
            <div className="s-actions">
              <button type="button" className="s-btn s-btn-main">
                Send
              </button>
              <button type="button" className="s-btn s-btn-quiet">
                Edit
              </button>
            </div>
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

export function TopA({ theme, accent }: VariantProps) {
  return <Stage top="a" theme={theme} accent={accent} />
}
export function TopB({ theme, accent }: VariantProps) {
  return <Stage top="b" theme={theme} accent={accent} />
}
export function TopC({ theme, accent }: VariantProps) {
  return <Stage top="c" theme={theme} accent={accent} />
}
export function TopD({ theme, accent }: VariantProps) {
  return <Stage top="d" theme={theme} accent={accent} />
}
