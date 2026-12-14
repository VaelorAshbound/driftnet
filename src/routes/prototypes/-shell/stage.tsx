// DN-11 prototype, step 1: one wallpaper behind the same plain sample
// content, so only the background is being judged. The blocks, the tab bar
// and the two corner buttons share one neutral frosted look (a blur, a tint,
// a thin rim). Their type, colour, shape and motion are later steps.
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
import type { WallKind } from "./shaders"
import type { Theme, VariantProps } from "./types"
import { Wallpaper } from "./wallpaper"

const ROOT: Record<WallKind, string> = {
  silk: "wall wall-silk",
  pearl: "wall wall-pearl",
  net: "wall wall-net",
  still: "wall wall-still",
}

function Stage({ kind, theme }: { kind: WallKind; theme: Theme }) {
  const [tab, setTab] = useState<TabId>("today")
  const draft = DRAFTS[0]
  const reply = REPLIES[0]
  return (
    <div className={ROOT[kind]} data-theme={theme}>
      <Wallpaper kind={kind} theme={theme} />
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
            <p className="s-strong">
              {draft.contact} · {draft.company}
            </p>
            <p>{draft.subject}</p>
          </article>
        ) : null}
        {reply ? (
          <article className="s-block s-frost">
            <p className="s-strong">
              {reply.name} · {reply.company}
            </p>
            <p>{reply.snippet}</p>
          </article>
        ) : null}
        <article className="s-block s-frost">
          <p className="s-strong">{LEAD.name}</p>
          <p>
            {LEAD.kind} in {LEAD.place}. Audit score {LEAD.score} out of 100.
          </p>
        </article>
        <article className="s-block s-frost">
          <p className="s-strong">
            {formatCents(EARNINGS.totalCents)} this month
          </p>
          <p>
            {EARNINGS.paid} paid, {EARNINGS.due} due:{" "}
            {formatCents(EARNINGS.dueCents)}.
          </p>
        </article>
        {/* Below the first screen: more of the same, to scroll over. */}
        <div className="s-more">
          {DRAFTS.map((item) => (
            <article key={item.id} className="s-block s-frost">
              <p className="s-strong">{item.subject}</p>
              <p>{item.preview}</p>
            </article>
          ))}
          {REPLIES.map((item) => (
            <article key={item.id} className="s-block s-frost">
              <p className="s-strong">
                {item.name} · {item.company}
              </p>
              <p>{item.body}</p>
            </article>
          ))}
        </div>
      </main>
      <nav className="s-tabs s-frost" aria-label="Main">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className="s-tab"
            aria-label={item.label}
            aria-current={tab === item.id ? "page" : undefined}
            onClick={() => setTab(item.id)}
          >
            <TabIcon id={item.id} on={tab === item.id} />
          </button>
        ))}
      </nav>
    </div>
  )
}

export function Silk({ theme }: VariantProps) {
  return <Stage kind="silk" theme={theme} />
}
export function Pearl({ theme }: VariantProps) {
  return <Stage kind="pearl" theme={theme} />
}
export function Net({ theme }: VariantProps) {
  return <Stage kind="net" theme={theme} />
}
export function Still({ theme }: VariantProps) {
  return <Stage kind="still" theme={theme} />
}
