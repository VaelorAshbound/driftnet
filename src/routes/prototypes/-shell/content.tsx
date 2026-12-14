// DN-11 prototype: the content (step 7, B Grouped). One glass card per kind
// of thing, its rows split by a hairline, a count above each group. A
// draft's actions are step 6's C: Send takes the width, Edit is a round
// pencil that opens the sheet (step 8). A sent draft folds away while its
// toast offers Undo (step 9). Step 10 adds the small parts: badges, the
// empty states (no drafts left; nothing to do today) and the skeleton
// shown while Today loads (parts.tsx).
import {
  DRAFTS,
  EARNINGS,
  LEAD,
  REPLIES,
  formatCents,
  type Draft,
} from "./data"
import { ActionIcon } from "./icons"
import {
  Badge,
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
  Skeleton,
} from "./parts"

export type Phase = "loading" | "live" | "clear"

export function Content({
  phase,
  sent,
  onSend,
  onEdit,
}: {
  phase: Phase
  sent: readonly string[]
  onSend: (draft: Draft) => void
  onEdit: (draft: Draft) => void
}) {
  if (phase === "loading") return <TodaySkeleton />
  return (
    <div className="s-content">
      {phase === "clear" ? (
        <AllClear />
      ) : (
        <>
          <Drafts sent={sent} onSend={onSend} onEdit={onEdit} />
          <Replies />
        </>
      )}
      <LeadCard />
      <Earnings />
    </div>
  )
}

function Drafts({
  sent,
  onSend,
  onEdit,
}: {
  sent: readonly string[]
  onSend: (draft: Draft) => void
  onEdit: (draft: Draft) => void
}) {
  const waiting = DRAFTS.length - sent.length
  return (
    <section className="s-block s-frost s-group" aria-label="Drafts">
      <h2 className="t-meta s-group-head">
        {waiting === 0
          ? "Drafts"
          : `${waiting} draft${waiting === 1 ? "" : "s"} waiting`}
      </h2>
      {DRAFTS.map((draft) => (
        <article
          key={draft.id}
          className="s-group-row"
          data-sent={sent.includes(draft.id) ? "" : undefined}
          inert={sent.includes(draft.id)}
        >
          <p className="s-tags">
            <Badge variant="secondary">{draft.channel}</Badge>
            {draft.score === undefined ? null : (
              <Badge variant="outline">Audit {draft.score}</Badge>
            )}
          </p>
          <h3 className="t-head">
            {draft.contact} · {draft.company}
          </h3>
          <p className="t-body t-lead">{draft.subject}</p>
          <p className="t-body t-two">{draft.preview}</p>
          <div className="s-actions s-actions-wide">
            <button
              type="button"
              className="s-btn s-btn-main"
              onClick={() => onSend(draft)}
            >
              Send
            </button>
            <button
              type="button"
              className="s-round s-btn-quiet"
              aria-label={`Edit the draft to ${draft.contact}`}
              aria-haspopup="dialog"
              onClick={() => onEdit(draft)}
            >
              <ActionIcon name="pencil" />
            </button>
          </div>
        </article>
      ))}
      {waiting === 0 ? (
        <Empty size="inline">
          <EmptyHeader>
            <EmptyMedia>
              <ActionIcon name="done" />
            </EmptyMedia>
            <EmptyTitle>All drafts sent</EmptyTitle>
            <EmptyDescription>
              New ones appear here as leads come in.
            </EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : null}
    </section>
  )
}

function Replies() {
  return (
    <section className="s-block s-frost s-group" aria-label="Replies">
      <h2 className="t-meta s-group-head">{REPLIES.length} new replies</h2>
      {REPLIES.map((reply) => (
        <article key={reply.id} className="s-group-row">
          <p className="t-meta">
            {reply.name}, {reply.company}
          </p>
          <p className="t-body">{reply.snippet}</p>
        </article>
      ))}
    </section>
  )
}

/** The win state: every draft sent, every reply answered. */
function AllClear() {
  return (
    <Empty className="s-block s-frost s-empty-page">
      <EmptyHeader>
        <EmptyMedia>
          <ActionIcon name="done" />
        </EmptyMedia>
        <EmptyTitle>All clear</EmptyTitle>
        <EmptyDescription>
          Every draft sent, every reply answered. New leads arrive tomorrow.
        </EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <p className="s-tags">
          <Badge>3 sent today</Badge>
          <Badge variant="secondary">2 replies answered</Badge>
        </p>
      </EmptyContent>
    </Empty>
  )
}

function LeadCard() {
  const high = LEAD.issues.filter((issue) => issue.severity === "high").length
  return (
    <article className="s-block s-frost s-row">
      <div>
        <h2 className="t-head">{LEAD.name}</h2>
        <p className="t-meta">
          {LEAD.kind} · {LEAD.place}
        </p>
        <p className="s-tags">
          <Badge variant="destructive">{high} urgent</Badge>
        </p>
      </div>
      <p className="s-score">
        <span className="t-score">{LEAD.score}</span>
        <span className="t-meta">audit score</span>
      </p>
    </article>
  )
}

function Earnings() {
  return (
    <article className="s-block s-frost">
      <p className="t-meta">This month</p>
      <p className="t-hero">{formatCents(EARNINGS.totalCents)}</p>
      <p className="s-tags">
        <Badge variant="secondary">{EARNINGS.paid} paid</Badge>
        <Badge variant="destructive">{EARNINGS.due} due</Badge>
      </p>
    </article>
  )
}

/** The same cards, drawn as placeholders while Today loads. */
function TodaySkeleton() {
  return (
    <div className="s-content s-loading" aria-busy="true">
      <output className="s-vh">Loading Today</output>
      <div className="s-block s-frost s-group">
        <Skeleton shape="title" w="s-w-30" />
        {[0, 1].map((row) => (
          <div key={row} className="s-group-row s-skel-row">
            <div className="s-tags">
              <Skeleton shape="pill" w="s-w-15" />
              <Skeleton shape="pill" w="s-w-20" />
            </div>
            <Skeleton shape="title" w="s-w-70" />
            <Skeleton w="s-w-85" />
            <Skeleton w="s-w-100" />
            <Skeleton w="s-w-60" />
            <div className="s-actions s-actions-wide">
              <Skeleton shape="button" />
              <Skeleton shape="round" />
            </div>
          </div>
        ))}
      </div>
      <div className="s-block s-frost s-group">
        <Skeleton shape="title" w="s-w-30" />
        {[0, 1].map((row) => (
          <div key={row} className="s-group-row s-skel-row">
            <Skeleton w="s-w-45" />
            <Skeleton w="s-w-100" />
            <Skeleton w="s-w-40" />
          </div>
        ))}
      </div>
      <div className="s-block s-frost s-row">
        <div className="s-skel-row s-w-60">
          <Skeleton shape="title" w="s-w-70" />
          <Skeleton w="s-w-50" />
        </div>
        <Skeleton shape="hero" w="s-w-15" />
      </div>
    </div>
  )
}
