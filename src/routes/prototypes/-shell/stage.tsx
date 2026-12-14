// DN-11 prototype, step 4: the tab bar. Wallpaper, type, accent and glass
// are decided; the four bars differ in how the tab you are on is marked
// (stage.css, .bar-a to -d) and, for D, in how the mark moves.
import { useRef, useState } from "react"
import {
  DRAFTS,
  EARNINGS,
  LEAD,
  REPLIES,
  TABS,
  formatCents,
  type TabId,
} from "./data"
import { ListIcon, PlusIcon, TabIcon } from "./icons"
import type { Accent, Theme, VariantProps } from "./types"
import { Wallpaper } from "./wallpaper"

type Bar = "a" | "b" | "c" | "d"

// The bar's geometry, as stage.css draws it: 4px padding, five 58px tabs.
const PAD = 4
const TAB = 58
const WIDTH = PAD * 2 + TAB * TABS.length

function clip(left: number, right: number, squeeze: number) {
  const y = PAD + squeeze
  return `inset(${y}px ${right}px ${y}px ${left}px round 26px)`
}

function sides(index: number): [number, number] {
  const left = PAD + TAB * index
  return [left, WIDTH - left - TAB]
}

/** D: the pill's leading edge runs ahead and the trailing edge follows, so
 *  it stretches toward the new tab, thins as it stretches, overshoots by a
 *  hair and settles. Clip-path only, so it stays on the compositor. A tap
 *  mid-move starts from where the pill is. */
function drop(layer: HTMLElement | null, from: number, to: number) {
  if (!layer || from === to) return
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
  const start = getComputedStyle(layer).clipPath
  for (const running of layer.getAnimations()) running.cancel()
  const [l1, r1] = sides(from)
  const [l2, r2] = sides(to)
  const ahead = to > from
  const lead = 0.85
  const trail = 0.3
  const left = l1 + (l2 - l1) * (ahead ? trail : lead)
  const right = r1 + (r2 - r1) * (ahead ? lead : trail)
  const thin = Math.min(6, 2 * Math.abs(to - from))
  layer.animate(
    [
      { clipPath: start, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
      { clipPath: clip(left, right, thin), offset: 0.45, easing: "ease-out" },
      {
        clipPath: clip(l2 - 2, r2 - 2, -1),
        offset: 0.78,
        easing: "ease-in-out",
      },
      { clipPath: clip(l2, r2, 0) },
    ],
    { duration: 340 }
  )
}

function Stage({
  bar,
  theme,
  accent,
}: {
  bar: Bar
  theme: Theme
  accent: Accent
}) {
  const [tab, setTab] = useState<TabId>("today")
  const pill = useRef<HTMLDivElement>(null)
  const at = TABS.findIndex((item) => item.id === tab)
  const choose = (id: TabId) => {
    if (bar === "d") {
      drop(
        pill.current,
        at,
        TABS.findIndex((item) => item.id === id)
      )
    }
    setTab(id)
  }
  const draft = DRAFTS[0]
  const reply = REPLIES[0]
  const waiting = DRAFTS.length
  return (
    <div
      className={`wall wall-type-a glass bar-${bar} accent-${accent}`}
      data-theme={theme}
    >
      <Wallpaper theme={theme} />
      <header className="s-top">
        <button type="button" className="s-round s-frost" aria-label="Add">
          <PlusIcon />
        </button>
        <button type="button" className="s-round s-frost" aria-label="More">
          <ListIcon />
        </button>
      </header>
      <main className="s-main">
        <h1 className="s-vh">Sample content</h1>
        {draft ? (
          <article className="s-block s-frost">
            <p className="t-meta">Next draft</p>
            <h2 className="t-head">
              {draft.contact} · {draft.company}
            </h2>
            <p className="t-body t-lead">{draft.subject}</p>
            <p className="t-body t-two">{draft.preview}</p>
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
              onClick={() => choose(item.id)}
            >
              <TabIcon id={item.id} on={bar === "a" && tab === item.id} />
              {count > 0 ? (
                <span className="s-badge" aria-hidden="true">
                  {count}
                </span>
              ) : null}
            </button>
          )
        })}
        {bar === "a" ? null : (
          <div className="s-sel" ref={pill} aria-hidden="true">
            {TABS.map((item) => (
              <span key={item.id}>
                <TabIcon id={item.id} on />
              </span>
            ))}
          </div>
        )}
      </nav>
    </div>
  )
}

export function BarA({ theme, accent }: VariantProps) {
  return <Stage bar="a" theme={theme} accent={accent} />
}
export function BarB({ theme, accent }: VariantProps) {
  return <Stage bar="b" theme={theme} accent={accent} />
}
export function BarC({ theme, accent }: VariantProps) {
  return <Stage bar="c" theme={theme} accent={accent} />
}
export function BarD({ theme, accent }: VariantProps) {
  return <Stage bar="d" theme={theme} accent={accent} />
}
