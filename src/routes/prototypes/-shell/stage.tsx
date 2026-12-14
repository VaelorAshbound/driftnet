// DN-11 prototype, step 3: shape. The chosen wallpaper (Pearl by day, the
// black pearl by night), Hanken Grotesk and the pearl-lilac accent stay
// fixed; the four options differ only in corner radii and in how much of the
// wallpaper each surface lets through (stage.css, .shape-a to -d).
import { useState } from "react"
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

type Shape = "a" | "b" | "c" | "d"

function Stage({
  shape,
  theme,
  accent,
}: {
  shape: Shape
  theme: Theme
  accent: Accent
}) {
  const [tab, setTab] = useState<TabId>("today")
  const draft = DRAFTS[0]
  const reply = REPLIES[0]
  const waiting = DRAFTS.length
  return (
    <div
      className={`wall wall-type-a shape-${shape} accent-${accent}`}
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
      <nav className="s-tabs s-frost" aria-label="Main">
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
              <TabIcon id={item.id} on={tab === item.id} />
              {count > 0 ? (
                <span className="s-badge" aria-hidden="true">
                  {count}
                </span>
              ) : null}
            </button>
          )
        })}
      </nav>
    </div>
  )
}

export function ShapeA({ theme, accent }: VariantProps) {
  return <Stage shape="a" theme={theme} accent={accent} />
}
export function ShapeB({ theme, accent }: VariantProps) {
  return <Stage shape="b" theme={theme} accent={accent} />
}
export function ShapeC({ theme, accent }: VariantProps) {
  return <Stage shape="c" theme={theme} accent={accent} />
}
export function ShapeD({ theme, accent }: VariantProps) {
  return <Stage shape="d" theme={theme} accent={accent} />
}
