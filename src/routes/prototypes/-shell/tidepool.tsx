// DN-11 prototype, variant 3: Tidepool. Axis: one decision at a time.
// The drafts are a deck: swipe the top card right to approve, left for
// later (buttons do the same). Editorial serif headlines, an iridescent rim
// as the brand flair, a capsule tab bar whose selected tab opens to show
// its name.
import { useRef, useState, type PointerEvent } from "react"
import {
  EARNINGS,
  NEXT_RUN,
  TABS,
  TAB_EMPTY,
  TODAY_LABEL,
  formatCents,
  splitCents,
  useToday,
  type Draft,
  type Lead,
  type Reply,
  type Today,
} from "./data"
import type { VariantProps } from "./types"
import { ArrowIcon, CheckIcon, TabIcon } from "./icons"
import { Sheet } from "./sheet"

const WORDS = ["No", "One", "Two", "Three", "Four", "Five", "Six"]
const count = (n: number, one: string, many: string) =>
  `${WORDS[n] ?? String(n)} ${n === 1 ? one : many}`

export function Tidepool({ demo, theme }: VariantProps) {
  const today = useToday(demo)
  const [reply, setReply] = useState<Reply | null>(null)
  const tabIndex = TABS.findIndex((tab) => tab.id === today.tab)
  const title = TABS[tabIndex]?.label ?? "Today"

  return (
    <div className="v-tidepool" data-theme={theme}>
      <div className="t-app">
        <main className="t-main">
          {today.tab !== "today" ? (
            <EmptyTab tab={today.tab} title={title} />
          ) : today.loading ? (
            <Skeleton />
          ) : (
            <TodayContent today={today} onReply={setReply} />
          )}
        </main>

        <nav className="t-tabs" aria-label="Main">
          {TABS.map((tab) => {
            const current = tab.id === today.tab
            return (
              <button
                key={tab.id}
                type="button"
                className="t-tab"
                aria-current={current ? "page" : undefined}
                onClick={() => today.setTab(tab.id)}
              >
                <TabIcon id={tab.id} size={22} />
                <span className="t-tab-label">{tab.label}</span>
              </button>
            )
          })}
        </nav>

        <output className="t-toast-slot">
          {today.toast && (
            <div key={today.toast.key} className="t-toast">
              <span>{today.toast.text}</span>
              <button type="button" onClick={today.undo}>
                Undo
              </button>
            </div>
          )}
        </output>
      </div>

      <Sheet
        className="t-sheet"
        label={reply ? `Reply from ${reply.name}` : "Reply"}
        open={reply !== null}
        onClose={() => setReply(null)}
      >
        {reply && (
          <div className="t-sheet-body">
            <p className="t-kicker">
              {reply.company} · {reply.received}
            </p>
            <h2>{reply.name}</h2>
            <p className="t-quote">{reply.body}</p>
            <button
              type="button"
              className="t-btn t-btn-primary"
              onClick={() => {
                today.handle(reply.id)
                setReply(null)
              }}
            >
              Mark handled
            </button>
          </div>
        )}
      </Sheet>
    </div>
  )
}

function TodayContent({
  today,
  onReply,
}: {
  today: Today
  onReply: (reply: Reply) => void
}) {
  const parts = [
    today.drafts.length > 0 && count(today.drafts.length, "draft", "drafts"),
    today.replies.length > 0 &&
      count(today.replies.length, "reply", "replies").toLowerCase(),
  ].filter(Boolean)

  return (
    <div className="t-sections">
      <header className="t-hero">
        <p className="t-kicker">{TODAY_LABEL}</p>
        <h1>{today.done ? "All caught up." : `${parts.join(", ")}.`}</h1>
      </header>

      {today.done ? (
        <section className="t-win" aria-label="Nothing to do">
          <div className="t-win-orb" aria-hidden="true">
            <CheckIcon size={34} />
          </div>
          <p>
            Every draft is out and every reply handled. The net drifts again at{" "}
            {NEXT_RUN}.
          </p>
        </section>
      ) : (
        <>
          {today.drafts.length > 0 && (
            <Deck
              drafts={today.drafts}
              onApprove={today.approve}
              onLater={today.skip}
            />
          )}
          {today.replies.length > 0 && (
            <section aria-labelledby="t-replies">
              <h2 id="t-replies" className="t-section-title">
                They wrote back
              </h2>
              <ul className="t-pebbles">
                {today.replies.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="t-pebble"
                      onClick={() => onReply(item)}
                    >
                      <span className="t-avatar" aria-hidden="true">
                        {item.initials}
                      </span>
                      <span className="t-pebble-text">
                        <span className="t-pebble-name">{item.name}</span>
                        <span className="t-dim">{item.snippet}</span>
                      </span>
                      <ArrowIcon size={20} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      <Earnings />
      {today.lead && <LeadCard lead={today.lead} onSkip={today.dismissLead} />}
    </div>
  )
}

const COMMIT_PX = 110
const COMMIT_SPEED = 0.6 // px per ms

/** The drafts as a deck. The top card follows the finger. */
function Deck({
  drafts,
  onApprove,
  onLater,
}: {
  drafts: Draft[]
  onApprove: (id: string) => void
  onLater: (id: string) => void
}) {
  const [fly, setFly] = useState<{ id: string; to: "right" | "left" } | null>(
    null
  )
  const card = useRef<HTMLElement>(null)
  const drag = useRef({ x: 0, t: 0, dx: 0, active: false })
  const top = drafts[0]

  function release(to: "right" | "left", id: string) {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const finish = () => {
      setFly(null)
      if (to === "right") onApprove(id)
      else onLater(id)
    }
    if (reduce) {
      finish()
      return
    }
    setFly({ id, to })
    setTimeout(finish, 260)
  }

  function onPointerDown(event: PointerEvent<HTMLElement>) {
    if (fly || (event.target as HTMLElement).closest("button")) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, t: event.timeStamp, dx: 0, active: true }
    card.current?.setAttribute("data-dragging", "")
  }

  function onPointerMove(event: PointerEvent<HTMLElement>) {
    const state = drag.current
    const element = card.current
    if (!state.active || !element) return
    state.dx = event.clientX - state.x
    element.style.transform = `translateX(${state.dx}px) rotate(${state.dx / 18}deg)`
    element.dataset.lean =
      state.dx > 40 ? "right" : state.dx < -40 ? "left" : ""
  }

  function onPointerUp(event: PointerEvent<HTMLElement>) {
    const state = drag.current
    const element = card.current
    if (!state.active || !element || !top) return
    state.active = false
    element.removeAttribute("data-dragging")
    const speed = Math.abs(state.dx) / Math.max(1, event.timeStamp - state.t)
    const commit = Math.abs(state.dx) > COMMIT_PX || speed > COMMIT_SPEED
    element.style.transform = ""
    element.dataset.lean = ""
    if (commit && state.dx !== 0)
      release(state.dx > 0 ? "right" : "left", top.id)
  }

  return (
    <section className="t-deck-wrap" aria-labelledby="t-deck-title">
      <h2 id="t-deck-title" className="t-section-title">
        Approve to send
        <span className="t-dim"> · swipe right, or left for later</span>
      </h2>
      <div className="t-deck">
        {drafts
          .slice(0, 3)
          .map((draft, depth) => (
            <article
              key={draft.id}
              ref={depth === 0 ? card : undefined}
              className="t-card"
              data-depth={depth}
              data-fly={fly && fly.id === draft.id ? fly.to : undefined}
              aria-hidden={depth > 0}
              aria-label={depth === 0 ? draft.company : undefined}
              onPointerDown={depth === 0 ? onPointerDown : undefined}
              onPointerMove={depth === 0 ? onPointerMove : undefined}
              onPointerUp={depth === 0 ? onPointerUp : undefined}
              onPointerCancel={depth === 0 ? onPointerUp : undefined}
            >
              <div className="t-card-inner">
                <div className="t-card-head">
                  <p className="t-kicker">
                    {draft.channel} to {draft.contact}
                  </p>
                  {draft.score !== undefined && (
                    <span className="t-badge">Audit {draft.score}</span>
                  )}
                </div>
                <h3>{draft.company}</h3>
                <p className="t-subject">{draft.subject}</p>
                <p className="t-dim t-preview">{draft.preview}</p>
                {depth === 0 && (
                  <div className="t-card-actions">
                    <button
                      type="button"
                      className="t-btn"
                      onClick={() => release("left", draft.id)}
                    >
                      Later
                    </button>
                    <button
                      type="button"
                      className="t-btn t-btn-primary"
                      onClick={() => release("right", draft.id)}
                    >
                      Approve &amp; send
                    </button>
                  </div>
                )}
              </div>
              <span className="t-stamp t-stamp-send" aria-hidden="true">
                Send
              </span>
              <span className="t-stamp t-stamp-later" aria-hidden="true">
                Later
              </span>
            </article>
          ))
          .reverse()}
      </div>
    </section>
  )
}

function Earnings() {
  const total = splitCents(EARNINGS.totalCents)
  return (
    <section className="t-earn" aria-labelledby="t-earn-title">
      <h2 id="t-earn-title" className="t-section-title">
        {EARNINGS.month}, earned
      </h2>
      <p className="t-amount">
        {total.whole}
        <span className="t-cents">{total.cents}</span>
      </p>
      <p className="t-dim">
        {EARNINGS.paid} invoices paid, {formatCents(EARNINGS.dueCents)} on its
        way. {EARNINGS.changePercent}% more than November.
      </p>
    </section>
  )
}

function LeadCard({ lead, onSkip }: { lead: Lead; onSkip: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="t-lead" aria-labelledby="t-lead-title">
      <div className="t-lead-top">
        <div className="t-gauge">
          <span aria-hidden="true">{lead.score}</span>
          <span className="t-visually-hidden">
            Audit score {lead.score} of 100
          </span>
        </div>
        <div>
          <p className="t-kicker">Worth a look</p>
          <h2 id="t-lead-title">{lead.name}</h2>
          <p className="t-dim">
            {lead.kind} · {lead.place}
          </p>
        </div>
      </div>
      <ul className="t-issues">
        {(open ? lead.issues : lead.issues.slice(0, 2)).map((issue) => (
          <li key={issue.label}>{issue.label}</li>
        ))}
      </ul>
      <div className="t-row">
        <button
          type="button"
          className="t-btn"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          {open ? "Fewer" : "All issues"}
        </button>
        <button type="button" className="t-btn t-btn-quiet" onClick={onSkip}>
          Skip
        </button>
      </div>
    </section>
  )
}

function EmptyTab({
  tab,
  title,
}: {
  tab: Exclude<Today["tab"], "today">
  title: string
}) {
  const copy = TAB_EMPTY[tab]
  return (
    <div className="t-sections">
      <header className="t-hero">
        <p className="t-kicker">{title}</p>
        <h1>{copy.title}.</h1>
      </header>
      <p className="t-dim t-empty-body">{copy.body}</p>
    </div>
  )
}

function Skeleton() {
  return (
    <div className="t-sections" aria-busy="true">
      <output className="t-visually-hidden">Loading Today</output>
      <div aria-hidden="true" className="t-skel t-skel-title" />
      <div aria-hidden="true" className="t-skel t-skel-card" />
      <div aria-hidden="true" className="t-skel t-skel-line" />
    </div>
  )
}
