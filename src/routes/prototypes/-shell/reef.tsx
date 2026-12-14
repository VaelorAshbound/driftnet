// DN-11 prototype, variant 1: Reef. Axis: a feed. The next thing to do is
// always the top post, full-bleed, with the one loud button; everything else
// waits below as smaller posts, and the rest of the queue hides behind a
// count. Clearing the top post brings the next one up into the same place.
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
} from "./data"
import { ArrowIcon, CheckIcon, LaterIcon, SendIcon } from "./icons"
import type { VariantProps } from "./types"

export function Reef({ demo, theme }: VariantProps) {
  return (
    <Shell
      name="reef"
      lens={{ shape: "pill", bend: 56, fringe: 0.07 }}
      demo={demo}
      theme={theme}
    >
      {(context) => <Feed {...context} />}
    </Shell>
  )
}

function Feed({ today, openReply, openAudit }: ShellContext) {
  const leaving = useLeaving(300)
  if (today.loading) return <Skeleton />
  const { next } = today
  const waiting = today.drafts.slice(1)
  const replies =
    next?.kind === "reply"
      ? today.replies.filter((reply) => reply.id !== next.reply.id)
      : today.replies

  return (
    <div className="r-feed">
      {next?.kind === "draft" && (
        <NowDraft
          key={next.draft.id}
          draft={next.draft}
          left={today.drafts.length}
          leaving={leaving.isLeaving(next.draft.id)}
          onSend={() =>
            leaving.leave(next.draft.id, () => today.approve(next.draft.id))
          }
          onLater={() =>
            leaving.leave(next.draft.id, () => today.skip(next.draft.id))
          }
        />
      )}
      {next?.kind === "reply" && (
        <NowReply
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
      {!next && <Win cleared={today.cleared} />}

      {waiting.length > 0 && <Queue drafts={waiting} />}

      {replies.map((reply) => (
        <ReplyPost
          key={reply.id}
          reply={reply}
          onOpen={() => openReply(reply)}
        />
      ))}

      {today.lead && (
        <LeadPost
          lead={today.lead}
          onAudit={openAudit}
          onSkip={today.dismissLead}
        />
      )}

      <MoneyPost />
    </div>
  )
}

function NowDraft({
  draft,
  left,
  leaving,
  onSend,
  onLater,
}: {
  draft: Draft
  left: number
  leaving: boolean
  onSend: () => void
  onLater: () => void
}) {
  return (
    <article className="r-now" data-leaving={leaving ? "" : undefined}>
      <div className="r-media">
        <SiteShot site={draft.site} />
        <p className="r-proof">{draft.proof}</p>
      </div>
      <div className="r-body">
        <div className="r-who">
          <span className="r-face">
            <Face who={draft.person} />
          </span>
          <p>
            <b>{draft.contact}</b>
            <span>
              {draft.company} · {draft.channel}
            </span>
          </p>
        </div>
        <h2 className="r-subject">{draft.subject}</h2>
        <p className="r-preview">{draft.preview}</p>
        <div className="r-acts">
          <button
            type="button"
            className="r-later"
            aria-label="Later"
            onClick={onLater}
          >
            <LaterIcon />
          </button>
          <button type="button" className="r-send" onClick={onSend}>
            <SendIcon />
            <span>Send</span>
            <span className="r-left">
              <span key={left}>{left}</span>
              <span className="g-vh"> left</span>
            </span>
          </button>
        </div>
      </div>
    </article>
  )
}

function NowReply({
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
    <article
      className="r-now r-now-reply"
      data-person={reply.person}
      data-leaving={leaving ? "" : undefined}
    >
      <div className="r-media r-media-reply">
        <span className="r-portrait">
          <Face who={reply.person} />
        </span>
      </div>
      <div className="r-body">
        <div className="r-who">
          <p>
            <b>{reply.name}</b>
            <span>
              {reply.company} · {reply.age} ago
            </span>
          </p>
        </div>
        <p className="r-said">{reply.body}</p>
        <div className="r-acts">
          <button type="button" className="r-open" onClick={onOpen}>
            Open
          </button>
          <button type="button" className="r-send" onClick={onHandled}>
            <CheckIcon />
            <span>Handled</span>
            <span className="r-left">
              <span key={left}>{left}</span>
              <span className="g-vh"> left</span>
            </span>
          </button>
        </div>
      </div>
    </article>
  )
}

/** The rest of the drafts, behind a count: they come up one at a time. */
function Queue({ drafts }: { drafts: Draft[] }) {
  return (
    <div className="r-queue">
      <div className="r-queue-thumbs" aria-hidden="true">
        {drafts.slice(0, 3).map((draft) => (
          <span key={draft.id} className="r-thumb">
            <SiteShot site={draft.site} />
          </span>
        ))}
      </div>
      <p>
        <b>+{drafts.length} ready</b>
        <span>{drafts.map((draft) => draft.company).join(", ")}</span>
      </p>
    </div>
  )
}

function ReplyPost({ reply, onOpen }: { reply: Reply; onOpen: () => void }) {
  return (
    <article className="r-reply" data-person={reply.person}>
      <button type="button" onClick={onOpen}>
        <span className="r-face r-face-big">
          <Face who={reply.person} />
        </span>
        <span className="r-bubble">
          <span className="r-bubble-who">
            <b>{reply.name}</b> {reply.company} · {reply.age}
          </span>
          <span className="r-bubble-text">{reply.snippet}</span>
        </span>
      </button>
    </article>
  )
}

function LeadPost({
  lead,
  onAudit,
  onSkip,
}: {
  lead: Lead
  onAudit: () => void
  onSkip: () => void
}) {
  return (
    <article className="r-lead">
      <div className="r-lead-media">
        <SiteShot site={lead.site} />
        <div className="r-dial">
          <ScoreRing score={lead.score} />
          <b>{lead.score}</b>
        </div>
      </div>
      <div className="r-lead-body">
        <h2 className="r-lead-name">{lead.name}</h2>
        <p className="r-lead-kind">
          {lead.kind} · {lead.place}
        </p>
        <ul className="r-issues">
          {lead.issues.slice(0, 2).map((issue) => (
            <li key={issue.label}>{issue.label}</li>
          ))}
        </ul>
        <div className="r-acts">
          <button type="button" className="r-open" onClick={onSkip}>
            Skip
          </button>
          <button
            type="button"
            className="r-open r-open-wide"
            onClick={onAudit}
          >
            See the audit
            <ArrowIcon size={20} />
          </button>
        </div>
      </div>
    </article>
  )
}

function MoneyPost() {
  const total = splitCents(EARNINGS.totalCents)
  return (
    <article className="r-money">
      <svg
        className="r-money-art"
        viewBox="0 0 376 240"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <circle cx="330" cy="30" r="120" />
        <circle cx="356" cy="214" r="70" />
      </svg>
      <p className="r-money-big">
        {total.whole}
        <small>{total.cents}</small>
      </p>
      <p className="r-money-sub">
        this month <b>+{EARNINGS.changePercent}%</b>
      </p>
      <div className="r-money-row">
        <WeekBars weeks={EARNINGS.weeksCents} />
        <p>
          <b>{EARNINGS.paid} paid</b>
          <span>
            {EARNINGS.due} due, {formatCents(EARNINGS.dueCents)}
          </span>
        </p>
      </div>
    </article>
  )
}

/** Nothing left: the payoff. The sun comes up once, then holds still. */
function Win({ cleared }: { cleared: number }) {
  return (
    <section className="r-win">
      <svg
        className="r-win-art"
        viewBox="0 0 400 380"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
      >
        <rect className="r-win-sky" width="400" height="380" />
        <g className="r-win-rays">
          <circle cx="200" cy="250" r="210" />
          <circle cx="200" cy="250" r="150" />
        </g>
        <circle className="r-win-sun" cx="200" cy="250" r="92" />
        <path
          className="r-win-sea r-win-sea-a"
          d="M0 262c40-16 70-16 110 0s70 16 110 0 70-16 110 0 50 12 70 6v112H0Z"
        />
        <path
          className="r-win-sea r-win-sea-b"
          d="M0 300c36-14 64-14 100 0s64 14 100 0 64-14 100 0 64 14 100 0v80H0Z"
        />
        <path
          className="r-win-sea r-win-sea-c"
          d="M0 338c30-10 54-10 84 0s54 10 84 0 54-10 84 0 54 10 84 0 44-8 64-4v46H0Z"
        />
      </svg>
      <div className="r-win-text">
        <h2>All clear.</h2>
        <p>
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
    <output className="r-feed r-skel" aria-busy="true">
      <span className="g-vh">Loading</span>
      <div className="r-media r-skel-media" />
      <div className="r-body">
        <div className="r-skel-line r-skel-who" />
        <div className="r-skel-line r-skel-a" />
        <div className="r-skel-line r-skel-b" />
        <div className="r-skel-line r-skel-c" />
        <div className="r-skel-btn" />
      </div>
    </output>
  )
}
