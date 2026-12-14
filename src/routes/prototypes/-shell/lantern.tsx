// DN-11 prototype, variant 2: Lantern. Axis: one thing at a time. Each thing
// to decide fills the phone as its own lit scene, with its one button always
// in the same place under the thumb. Scenes stack like cards: the next one
// shows through the glass tab bar. Thin marks at the top count what is left.
import { useRef, useState, type ReactNode, type UIEvent } from "react"
import { Face, SiteShot, WeekBars } from "./art"
import { Shell, type ShellContext } from "./chrome"
import {
  EARNINGS,
  formatCents,
  splitCents,
  useLeaving,
  type Draft,
  type Lead,
  type Reply,
} from "./data"
import { ArrowIcon, CheckIcon, LaterIcon, SendIcon } from "./icons"
import type { VariantProps } from "./types"

export function Lantern({ demo, theme }: VariantProps) {
  return (
    <Shell
      name="lantern"
      lens={{ shape: "pill", bend: 50, fringe: 0 }}
      demo={demo}
      theme={theme}
    >
      {(context) => <Deck {...context} />}
    </Shell>
  )
}

type Scene = { key: string; todo: boolean; node: ReactNode }

function Deck({ today, openReply, openAudit }: ShellContext) {
  const leaving = useLeaving(380)
  const [active, setActive] = useState(0)
  const scroller = useRef<HTMLDivElement>(null)

  if (today.loading) return <Skeleton />

  const scenes: Scene[] = [
    ...today.drafts.map((draft) => ({
      key: draft.id,
      todo: true,
      node: (
        <DraftScene
          draft={draft}
          leaving={leaving.isLeaving(draft.id)}
          onSend={() => leaving.leave(draft.id, () => today.approve(draft.id))}
          onLater={() => leaving.leave(draft.id, () => today.skip(draft.id))}
        />
      ),
    })),
    ...today.replies.map((reply) => ({
      key: reply.id,
      todo: true,
      node: (
        <ReplyScene
          reply={reply}
          leaving={leaving.isLeaving(reply.id)}
          onOpen={() => openReply(reply)}
          onHandled={() =>
            leaving.leave(reply.id, () => today.handle(reply.id))
          }
        />
      ),
    })),
  ]
  if (today.done)
    scenes.push({
      key: "win",
      todo: false,
      node: <WinScene cleared={today.cleared} />,
    })
  if (today.lead) {
    const lead = today.lead
    scenes.push({
      key: "lead",
      todo: false,
      node: (
        <LeadScene
          lead={lead}
          leaving={leaving.isLeaving("lead")}
          onAudit={openAudit}
          onSkip={() => leaving.leave("lead", today.dismissLead)}
        />
      ),
    })
  }
  scenes.push({
    key: "money",
    todo: false,
    node: <MoneyScene onDeals={() => today.setScreen("deals")} />,
  })

  const onScroll = (event: UIEvent<HTMLDivElement>) => {
    const first = event.currentTarget.querySelector<HTMLElement>(".l-scene")
    if (!first) return
    const step = first.offsetHeight - 44
    const index = Math.round(event.currentTarget.scrollTop / step)
    if (index !== active) setActive(index)
  }

  return (
    <div ref={scroller} className="l-deck" data-scroller="" onScroll={onScroll}>
      <div className="l-marks" aria-hidden="true">
        {scenes.map((scene, index) => (
          <i
            key={scene.key}
            data-on={index === active ? "" : undefined}
            data-todo={scene.todo ? "" : undefined}
          />
        ))}
      </div>
      {scenes.map((scene) => (
        <div key={scene.key} className="l-slot">
          {scene.node}
        </div>
      ))}
    </div>
  )
}

function DraftScene({
  draft,
  leaving,
  onSend,
  onLater,
}: {
  draft: Draft
  leaving: boolean
  onSend: () => void
  onLater: () => void
}) {
  return (
    <section
      className="l-scene"
      data-tone={draft.site}
      data-leaving={leaving ? "" : undefined}
    >
      <div className="l-art">
        <SiteShot site={draft.site} />
      </div>
      <div className="l-copy">
        <p className="l-to">
          <span className="l-face">
            <Face who={draft.person} />
          </span>
          <b>{draft.contact}</b>
          <span>{draft.company}</span>
        </p>
        <h2 className="l-head">{draft.subject}</h2>
        <p className="l-lede">{draft.preview}</p>
      </div>
      <div className="l-acts">
        <button
          type="button"
          className="l-quiet"
          aria-label="Later"
          onClick={onLater}
        >
          <LaterIcon />
        </button>
        <button type="button" className="l-go" onClick={onSend}>
          <span>Send</span>
          <SendIcon />
        </button>
      </div>
    </section>
  )
}

function ReplyScene({
  reply,
  leaving,
  onOpen,
  onHandled,
}: {
  reply: Reply
  leaving: boolean
  onOpen: () => void
  onHandled: () => void
}) {
  return (
    <section
      className="l-scene l-scene-reply"
      data-tone={reply.person}
      data-leaving={leaving ? "" : undefined}
    >
      <div className="l-art l-art-face">
        <Face who={reply.person} />
      </div>
      <div className="l-copy">
        <p className="l-to">
          <b>{reply.name}</b>
          <span>
            {reply.company} · {reply.age} ago
          </span>
        </p>
        <p className="l-quote">{reply.snippet}</p>
      </div>
      <div className="l-acts">
        <button type="button" className="l-quiet l-quiet-wide" onClick={onOpen}>
          Read
        </button>
        <button type="button" className="l-go" onClick={onHandled}>
          <span>Handled</span>
          <CheckIcon />
        </button>
      </div>
    </section>
  )
}

function LeadScene({
  lead,
  leaving,
  onAudit,
  onSkip,
}: {
  lead: Lead
  leaving: boolean
  onAudit: () => void
  onSkip: () => void
}) {
  return (
    <section
      className="l-scene l-scene-lead"
      data-tone={lead.site}
      data-leaving={leaving ? "" : undefined}
    >
      <div className="l-art">
        <SiteShot site={lead.site} />
      </div>
      <div className="l-copy">
        <p className="l-score">
          <b>{lead.score}</b>
          <span>out of 100</span>
        </p>
        <h2 className="l-head">{lead.name}</h2>
        <p className="l-lede">
          {lead.kind} in {lead.place}. {lead.issues[0]?.label}, and{" "}
          {lead.issues.length - 1} more.
        </p>
      </div>
      <div className="l-acts">
        <button type="button" className="l-quiet l-quiet-wide" onClick={onSkip}>
          Skip
        </button>
        <button type="button" className="l-go l-go-plain" onClick={onAudit}>
          <span>See the audit</span>
          <ArrowIcon />
        </button>
      </div>
    </section>
  )
}

function MoneyScene({ onDeals }: { onDeals: () => void }) {
  const total = splitCents(EARNINGS.totalCents)
  return (
    <section className="l-scene l-scene-money" data-tone="money">
      <div className="l-money-art" aria-hidden="true">
        <WeekBars weeks={EARNINGS.weeksCents} />
      </div>
      <div className="l-copy l-copy-money">
        <p className="l-money">
          {total.whole}
          <small>{total.cents}</small>
        </p>
        <p className="l-lede">
          This month, up {EARNINGS.changePercent}% on the last. {EARNINGS.paid}{" "}
          paid, {EARNINGS.due} due: {formatCents(EARNINGS.dueCents)}.
        </p>
        <button type="button" className="l-quiet l-more" onClick={onDeals}>
          <span>See deals</span>
          <ArrowIcon size={18} />
        </button>
      </div>
    </section>
  )
}

/** Nothing left: lanterns go up once, then hang still. */
function WinScene({ cleared }: { cleared: number }) {
  return (
    <section className="l-scene l-scene-win" data-tone="win">
      <svg
        className="l-win-art"
        viewBox="0 0 400 520"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="l-halo">
            <stop offset="0" stopColor="#ffd27a" stopOpacity="0.85" />
            <stop offset="0.28" stopColor="#ffb224" stopOpacity="0.42" />
            <stop offset="1" stopColor="#ffb224" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="l-paper" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fff1c9" />
            <stop offset="0.55" stopColor="#ffc24a" />
            <stop offset="1" stopColor="#f08a1c" />
          </linearGradient>
        </defs>
        <g className="l-lamp l-lamp-a">
          <circle cx="92" cy="150" r="96" />
          <rect x="72" y="118" width="40" height="58" rx="13" />
        </g>
        <g className="l-lamp l-lamp-b">
          <circle cx="212" cy="236" r="160" />
          <rect x="178" y="184" width="68" height="98" rx="22" />
        </g>
        <g className="l-lamp l-lamp-c">
          <circle cx="330" cy="120" r="78" />
          <rect x="315" y="96" width="30" height="44" rx="10" />
        </g>
        <g className="l-lamp l-lamp-d">
          <circle cx="318" cy="356" r="62" />
          <rect x="307" y="338" width="22" height="32" rx="8" />
        </g>
        <g className="l-lamp l-lamp-e">
          <circle cx="70" cy="368" r="52" />
          <rect x="61" y="353" width="18" height="26" rx="7" />
        </g>
      </svg>
      <div className="l-copy l-copy-win">
        <h2 className="l-head l-head-win">All clear.</h2>
        <p className="l-lede">
          {cleared > 0
            ? `${cleared} cleared just now. The net goes out again tonight.`
            : "Nothing waits for you. The net goes out again tonight."}
        </p>
      </div>
    </section>
  )
}

function Skeleton() {
  return (
    <output className="l-deck l-skel" aria-busy="true">
      <span className="g-vh">Loading</span>
      <div className="l-slot">
        <div className="l-scene" data-tone="skel">
          <div className="l-art l-skel-art" />
          <div className="l-copy">
            <div className="l-skel-line l-skel-a" />
            <div className="l-skel-line l-skel-b" />
            <div className="l-skel-line l-skel-c" />
          </div>
          <div className="l-acts">
            <div className="l-skel-btn" />
          </div>
        </div>
      </div>
    </output>
  )
}
