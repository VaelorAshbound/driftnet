// DN-11 prototype, variant 3: Mosaic. Axis: a board. The whole day on one
// screen as colour-blocked tiles with poster numerals; the biggest tile is
// always the next thing to do and holds the only loud button. Drafts sit in
// it as a fanned deck: send one and the next card comes forward.
import { Face, ScoreRing, SiteShot, WeekBars } from "./art"
import { Shell, type ShellContext } from "./chrome"
import {
  EARNINGS,
  formatCents,
  splitCents,
  useLeaving,
  type Draft,
  type Lead,
  type Reply,
  type Today,
} from "./data"
import { ArrowIcon, CheckIcon, LaterIcon, SendIcon } from "./icons"
import type { VariantProps } from "./types"

/** Fictional: what last night's run found. */
const CAUGHT = 14

export function Mosaic({ demo, theme }: VariantProps) {
  return (
    <Shell
      name="mosaic"
      lens={{ shape: "block", bend: 60, fringe: 0.16 }}
      demo={demo}
      theme={theme}
    >
      {(context) => <Board {...context} />}
    </Shell>
  )
}

function Board({ today, openReply, openAudit }: ShellContext) {
  const leaving = useLeaving(300)
  if (today.loading) return <Skeleton />
  const { next } = today
  const firstReply = today.replies[0]

  return (
    <div className="m-board">
      {next?.kind === "draft" && (
        <DeckTile
          drafts={today.drafts}
          isLeaving={leaving.isLeaving}
          onSend={(id) => leaving.leave(id, () => today.approve(id))}
          onLater={today.skip}
        />
      )}
      {next?.kind === "reply" && (
        <ReplyHero
          key={next.reply.id}
          reply={next.reply}
          left={today.replies.length}
          leaving={leaving.isLeaving(next.reply.id)}
          onOpen={() => openReply(next.reply)}
          onHandled={() =>
            leaving.leave(next.reply.id, () => today.handle(next.reply.id))
          }
        />
      )}
      {!next && <WinTile cleared={today.cleared} />}

      {next?.kind === "draft" && firstReply ? (
        <RepliesTile
          replies={today.replies}
          onOpen={() => openReply(firstReply)}
        />
      ) : (
        <ClearTile done={today.done} />
      )}

      <MoneyTile />

      {today.lead && (
        <LeadTile
          lead={today.lead}
          onAudit={openAudit}
          onSkip={today.dismissLead}
        />
      )}

      <NetTile today={today} />
    </div>
  )
}

function DeckTile({
  drafts,
  isLeaving,
  onSend,
  onLater,
}: {
  drafts: Draft[]
  isLeaving: (id: string) => boolean
  onSend: (id: string) => void
  onLater: (id: string) => void
}) {
  const staying = drafts.filter((draft) => !isLeaving(draft.id))
  const top = staying[0] ?? drafts[0]
  if (!top) return null
  // While a card is still in the air, a second tap is a slip, not a choice:
  // it must not send the next message too.
  const busy = staying.length < drafts.length
  return (
    <section className="m-tile m-hero">
      {/* Cards keep their key, so a card moving up the deck is one element
          changing depth: CSS carries it there, and a new tap redirects it. */}
      <div className="m-deck" aria-hidden="true">
        {drafts.map((draft) => {
          const at = staying.indexOf(draft)
          return (
            <div
              key={draft.id}
              className="m-card"
              data-depth={Math.min(Math.max(at, 0), 3)}
              data-leaving={at < 0 ? "" : undefined}
            >
              <SiteShot site={draft.site} />
            </div>
          )
        })}
      </div>
      <div key={top.id} className="m-hero-copy">
        <p className="m-who">
          <span className="m-face">
            <Face who={top.person} />
          </span>
          <b>{top.contact}</b>
          <span>{top.company}</span>
        </p>
        <h2 className="m-subject">{top.subject}</h2>
      </div>
      <div className="m-acts">
        <button
          type="button"
          className="m-later"
          aria-label="Later"
          onClick={() => {
            if (!busy) onLater(top.id)
          }}
        >
          <LaterIcon />
        </button>
        <button
          type="button"
          className="m-send"
          onClick={() => {
            if (!busy) onSend(top.id)
          }}
        >
          <SendIcon />
          <span>Send</span>
          <span className="m-left">
            <span key={drafts.length}>{drafts.length}</span>
            <span className="g-vh"> left</span>
          </span>
        </button>
      </div>
    </section>
  )
}

function ReplyHero({
  reply,
  left,
  leaving,
  onOpen,
  onHandled,
}: {
  reply: Reply
  left: number
  leaving: boolean
  onOpen: () => void
  onHandled: () => void
}) {
  return (
    <section
      className="m-tile m-hero m-hero-reply"
      data-leaving={leaving ? "" : undefined}
    >
      <div className="m-portrait" aria-hidden="true">
        <Face who={reply.person} />
      </div>
      <div className="m-hero-copy">
        <p className="m-who">
          <b>{reply.name}</b>
          <span>
            {reply.company} · {reply.age} ago
          </span>
        </p>
        <p className="m-said">{reply.snippet}</p>
      </div>
      <div className="m-acts">
        <button type="button" className="m-later m-later-wide" onClick={onOpen}>
          Read
        </button>
        <button type="button" className="m-send" onClick={onHandled}>
          <CheckIcon />
          <span>Handled</span>
          <span className="m-left">
            <span key={left}>{left}</span>
            <span className="g-vh"> left</span>
          </span>
        </button>
      </div>
    </section>
  )
}

/** Nothing left: the big tile turns into the payoff. */
function WinTile({ cleared }: { cleared: number }) {
  return (
    <section className="m-tile m-hero m-win">
      <svg
        className="m-confetti"
        viewBox="0 0 384 230"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <rect
          x="40"
          y="56"
          width="34"
          height="34"
          rx="9"
          transform="rotate(-14 57 73)"
        />
        <circle cx="128" cy="38" r="15" />
        <rect
          x="186"
          y="70"
          width="64"
          height="26"
          rx="13"
          transform="rotate(10 218 83)"
        />
        <circle cx="318" cy="60" r="24" />
        <rect
          x="286"
          y="132"
          width="30"
          height="30"
          rx="8"
          transform="rotate(22 301 147)"
        />
        <circle cx="70" cy="150" r="20" />
        <rect
          x="130"
          y="128"
          width="48"
          height="22"
          rx="11"
          transform="rotate(-18 154 139)"
        />
        <circle cx="232" cy="168" r="12" />
        <path d="m160 190 16 16 30-34" />
      </svg>
      <div className="m-hero-copy">
        <h2 className="m-win-line">All clear.</h2>
        <p className="m-win-sub">
          {cleared > 0
            ? `${cleared} cleared just now. The net goes out again tonight.`
            : "Nothing waits for you. The net goes out again tonight."}
        </p>
      </div>
    </section>
  )
}

function RepliesTile({
  replies,
  onOpen,
}: {
  replies: Reply[]
  onOpen: () => void
}) {
  const first = replies[0]
  if (!first) return null
  return (
    <button type="button" className="m-tile m-replies" onClick={onOpen}>
      <span className="m-tile-top">
        <span className="m-faces" aria-hidden="true">
          {replies.slice(0, 3).map((reply) => (
            <span key={reply.id} className="m-face">
              <Face who={reply.person} />
            </span>
          ))}
        </span>
        <b className="m-num">
          <span key={replies.length}>{replies.length}</span>
          <span className="g-vh"> wrote back</span>
        </b>
      </span>
      <span className="m-tile-line">{first.snippet}</span>
    </button>
  )
}

/** A tile with nothing left in it says so, and stays where it was. */
function ClearTile({ done }: { done: boolean }) {
  return (
    <div className="m-tile m-clear">
      <span className="m-clear-tick" aria-hidden="true">
        <CheckIcon size={30} />
      </span>
      <span className="m-tile-line">
        {done ? "Everyone answered" : "Replies are up top"}
      </span>
    </div>
  )
}

function MoneyTile() {
  const total = splitCents(EARNINGS.totalCents)
  return (
    <div className="m-tile m-money">
      <p className="m-money-big">
        {total.whole}
        <small>{total.cents}</small>
      </p>
      <p className="m-money-sub">
        this month <b>+{EARNINGS.changePercent}%</b>
      </p>
      <WeekBars weeks={EARNINGS.weeksCents} />
      <p className="m-money-due">
        {EARNINGS.due} due, {formatCents(EARNINGS.dueCents)}
      </p>
    </div>
  )
}

function LeadTile({
  lead,
  onAudit,
  onSkip,
}: {
  lead: Lead
  onAudit: () => void
  onSkip: () => void
}) {
  return (
    <section className="m-tile m-lead">
      <div className="m-lead-shot" aria-hidden="true">
        <SiteShot site={lead.site} />
      </div>
      <div className="m-lead-body">
        <div className="m-lead-score">
          <ScoreRing score={lead.score} />
          <b>{lead.score}</b>
        </div>
        <h2 className="m-lead-name">{lead.name}</h2>
        <p className="m-lead-kind">
          {lead.kind} · {lead.place}
        </p>
        <div className="m-lead-acts">
          <button type="button" className="m-chip" onClick={onSkip}>
            Skip
          </button>
          <button type="button" className="m-chip m-chip-on" onClick={onAudit}>
            Audit
            <ArrowIcon size={18} />
          </button>
        </div>
      </div>
    </section>
  )
}

function NetTile({ today }: { today: Today }) {
  return (
    <button
      type="button"
      className="m-tile m-net"
      onClick={() => today.setScreen("leads")}
    >
      <svg
        className="m-net-art"
        viewBox="0 0 384 150"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <path d="M-10 20c60 40 120 40 180 0s120-40 220 0M-10 60c60 40 120 40 180 0s120-40 220 0M-10 100c60 40 120 40 180 0s120-40 220 0M-10 140c60 40 120 40 180 0s120-40 220 0" />
        <path d="M30-10c-30 60-30 110 0 170M110-10c-30 60-30 110 0 170M190-10c-30 60-30 110 0 170M270-10c-30 60-30 110 0 170M350-10c-30 60-30 110 0 170" />
        <circle cx="96" cy="52" r="9" />
        <circle cx="252" cy="88" r="9" />
        <circle cx="330" cy="38" r="9" />
      </svg>
      <span className="m-num m-num-net">{CAUGHT}</span>
      <span className="m-tile-line">
        new leads caught overnight
        <ArrowIcon size={18} />
      </span>
    </button>
  )
}

function Skeleton() {
  return (
    <output className="m-board m-skel" aria-busy="true">
      <span className="g-vh">Loading</span>
      <div className="m-tile m-hero m-skel-tile" />
      <div className="m-tile m-skel-tile" />
      <div className="m-tile m-skel-tile" />
      <div className="m-tile m-lead m-skel-tile" />
    </output>
  )
}
