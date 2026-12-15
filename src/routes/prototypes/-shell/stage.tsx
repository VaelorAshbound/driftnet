// DN-11 prototype, step 11: Today's layout. Everything else is decided
// (wallpaper to the small parts). The four options (content.tsx) arrange
// the same content: A List, B Focus, C Progress, D Glance. Today shows the
// skeleton for a moment, then the content; ?state=loading holds the
// skeleton, ?state=empty shows the all-clear win state.
import { useEffect, useRef, useState, type RefObject } from "react"
import { Content, type Layout, type Phase } from "./content"
import { DRAFTS, TABS, type Draft, type TabId } from "./data"
import { ActionIcon, TabIcon, type ActionName } from "./icons"
import { Sheet, type Editing } from "./sheet"
import { Toaster, toast } from "./toast"
import type { Demo } from "./data"
import type { Accent, Theme, VariantProps } from "./types"
import { Wallpaper } from "./wallpaper"

type Action = { label: string; icon: ActionName }
type Middle =
  | { kind: "search"; label: string }
  | { kind: "switch"; label: string; options: [string, string] }

/** The top row of each page. The positions never move: a page without a
 *  left button or a middle control leaves that place empty. */
export const TOP: Record<
  TabId,
  { left?: Action; middle?: Middle; right: Action }
> = {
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
export function Switch({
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

/** D: the row is tied to the scroll, as Instagram's is. Scrolling down
 *  pushes it up by exactly as much as the page moved, scrolling up pulls it
 *  back the same way, and when the scroll ends it settles fully in or fully
 *  out. Written straight to the element's style (CSSOM), never through
 *  React state, so it moves in the same frame as the page. */
export function useScrollLinked(row: RefObject<HTMLElement | null>) {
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
    // Focus landing in the row (Tab, or a page's name taking focus) brings
    // it back into view: focus never sits on something scrolled away.
    const reveal = () => {
      offset = 0
      place(true)
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("scrollend", settle)
    el.addEventListener("focusin", reveal)
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("scrollend", settle)
      el.removeEventListener("focusin", reveal)
      clearTimeout(timer)
      el.style.translate = ""
      el.style.transition = ""
    }
  }, [row])
}

/** How long Today shows its skeleton before the content (a real fetch). */
export const LOAD_MS = 1400

function Stage({
  layout,
  demo,
  theme,
  accent,
}: {
  layout: Layout
  demo: Demo
  theme: Theme
  accent: Accent
}) {
  const [loading, setLoading] = useState(demo !== "empty")
  useEffect(() => {
    if (demo !== "live") return
    const timer = setTimeout(() => setLoading(false), LOAD_MS)
    return () => clearTimeout(timer)
  }, [demo])
  const [tab, setTab] = useState<TabId>("today")
  const [editing, setEditing] = useState<Editing | null>(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [sent, setSent] = useState<readonly string[]>(
    demo === "empty" ? DRAFTS.map((draft) => draft.id) : []
  )
  const phase: Phase = loading ? "loading" : demo === "empty" ? "clear" : "live"
  const wall = useRef<HTMLDivElement>(null)
  const header = useRef<HTMLElement>(null)
  useScrollLinked(header)
  const at = TABS.findIndex((item) => item.id === tab)
  const row = TOP[tab]
  const waiting = DRAFTS.length - sent.length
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
  return (
    <Toaster container={wall}>
      <div
        ref={wall}
        className={`wall wall-type-a glass accent-${accent}`}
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
          <Content
            layout={layout}
            phase={phase}
            sent={sent}
            onSend={send}
            onEdit={(draft) => {
              setEditing({ draft, n: (editing?.n ?? 0) + 1 })
              setSheetOpen(true)
            }}
          />
        </main>
        <nav className="s-tabs s-frost" aria-label="Main" data-at={at}>
          {TABS.map((item) => {
            const count = item.id === "approve" && !loading ? waiting : 0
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

export function ListLayout({ demo, theme, accent }: VariantProps) {
  return <Stage layout="list" demo={demo} theme={theme} accent={accent} />
}
export function FocusLayout({ demo, theme, accent }: VariantProps) {
  return <Stage layout="focus" demo={demo} theme={theme} accent={accent} />
}
export function ProgressLayout({ demo, theme, accent }: VariantProps) {
  return <Stage layout="progress" demo={demo} theme={theme} accent={accent} />
}
export function GlanceLayout({ demo, theme, accent }: VariantProps) {
  return <Stage layout="glance" demo={demo} theme={theme} accent={accent} />
}
