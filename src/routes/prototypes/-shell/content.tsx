// DN-11 prototype: Today's content. Every part is decided: grouped glass
// cards (step 7), the wide Send with a round Edit that opens the sheet (6,
// 8), a sent draft that waits behind a toast with Undo (9), and the soft
// badges, empty states and skeleton (10, parts.tsx). Step 11 arranges them:
//   A List      every kind of thing in its own card, drafts first
//   B Focus     one draft at a time on a stack; the rest in one short card
//   C Progress  List, under a bar that fills as the drafts go out
//   D Glance    the numbers first as tiles, the drafts under them
import { useState } from "react"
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
export type Layout = "list" | "focus" | "progress" | "glance"

type Actions = {
  sent: readonly string[]
  onSend: (draft: Draft) => void
  onEdit: (draft: Draft) => void
  /** DN-12: offline, Send and Edit stay visible but say why they're off. */
  offline?: boolean
}

export function Content({
  layout,
  phase,
  ...actions
}: Actions & { layout: Layout; phase: Phase }) {
  if (phase === "loading") return <TodaySkeleton layout={layout} />
  const clear = phase === "clear"
  if (layout === "focus")
    return (
      <div className="s-content">
        {clear ? <AllClear /> : <Deck {...actions} />}
        <AlsoToday clear={clear} />
      </div>
    )
  if (layout === "glance")
    return (
      <div className="s-content">
        <Tiles clear={clear} />
        {clear ? <AllClear /> : <Drafts {...actions} />}
      </div>
    )
  return (
    <div className="s-content">
      {layout === "progress" ? <Progress sent={actions.sent} /> : null}
      {clear ? (
        <AllClear />
      ) : (
        <>
          <Drafts {...actions} />
          <Replies />
        </>
      )}
      <LeadCard />
      <Earnings />
    </div>
  )
}

function waitingLabel(waiting: number) {
  return `${waiting} draft${waiting === 1 ? "" : "s"} waiting`
}

/** A draft's tags, who and what, the start of the message, and its two
 *  actions. */
function DraftBody({
  draft,
  onSend,
  onEdit,
  offline = false,
}: {
  draft: Draft
  onSend: (draft: Draft) => void
  onEdit: (draft: Draft) => void
  offline?: boolean
}) {
  const reason = `needs-${draft.id}`
  return (
    <>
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
          aria-disabled={offline || undefined}
          aria-describedby={offline ? reason : undefined}
          onClick={() => {
            if (!offline) onSend(draft)
          }}
        >
          Send
        </button>
        <button
          type="button"
          className="s-round s-btn-quiet"
          aria-label={`Edit the draft to ${draft.contact}`}
          aria-haspopup={offline ? undefined : "dialog"}
          aria-disabled={offline || undefined}
          aria-describedby={offline ? reason : undefined}
          onClick={() => {
            if (!offline) onEdit(draft)
          }}
        >
          <ActionIcon name="pencil" />
        </button>
      </div>
      {offline ? (
        <p className="t-meta s-needs" id={reason}>
          Needs a connection
        </p>
      ) : null}
    </>
  )
}

function DraftsSent() {
  return (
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
  )
}

function Drafts({ sent, onSend, onEdit, offline }: Actions) {
  const waiting = DRAFTS.length - sent.length
  return (
    <section className="s-block s-frost s-group" aria-label="Drafts">
      <h2 className="t-meta s-group-head">
        {waiting === 0 ? "Drafts" : waitingLabel(waiting)}
      </h2>
      {DRAFTS.map((draft) => (
        <article
          key={draft.id}
          className="s-group-row"
          data-sent={sent.includes(draft.id) ? "" : undefined}
          inert={sent.includes(draft.id)}
        >
          <DraftBody
            draft={draft}
            onSend={onSend}
            onEdit={onEdit}
            offline={offline}
          />
        </article>
      ))}
      {waiting === 0 ? <DraftsSent /> : null}
    </section>
  )
}

/** B: the next draft on top of a stack. Sending lifts it away while the
 *  next one comes forward; Undo puts a draft back in its place. */
function Deck({ sent, onSend, onEdit }: Actions) {
  const queue = DRAFTS.filter((draft) => !sent.includes(draft.id))
  const [leaving, setLeaving] = useState<Draft | null>(null)
  const top = queue[0]
  const send = (draft: Draft) => {
    setLeaving(draft)
    onSend(draft)
  }
  return (
    <section
      className="s-deck"
      aria-label="Drafts"
      data-behind={Math.min(Math.max(queue.length - 1, 0), 2)}
    >
      <div className="s-deck-stack">
        {top ? (
          <article key={top.id} className="s-block s-frost s-deck-card">
            <h2 className="t-meta s-group-head">
              Next up · {waitingLabel(queue.length)}
            </h2>
            <DraftBody draft={top} onSend={send} onEdit={onEdit} />
          </article>
        ) : (
          <div className="s-block s-frost s-deck-card">
            <DraftsSent />
          </div>
        )}
        {leaving ? (
          <article
            key={`leaving-${leaving.id}`}
            className="s-block s-frost s-deck-card s-deck-leave"
            aria-hidden="true"
            inert
            onAnimationEnd={(event) => {
              if (event.target === event.currentTarget) setLeaving(null)
            }}
          >
            <h2 className="t-meta s-group-head">Sending</h2>
            <DraftBody draft={leaving} onSend={send} onEdit={onEdit} />
          </article>
        ) : null}
      </div>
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

/** Computed on use: a top-level value would keep the sample data in the
 *  production build (e2e/prototype.spec.ts). */
function urgent() {
  return LEAD.issues.filter((issue) => issue.severity === "high").length
}

/** B: replies, the lead and the month in one short card, a row each. */
function AlsoToday({ clear }: { clear: boolean }) {
  return (
    <section className="s-block s-frost s-group" aria-label="Also today">
      <h2 className="t-meta s-group-head">Also today</h2>
      {clear ? null : (
        <article className="s-group-row s-row">
          <div>
            <h3 className="t-head">New replies</h3>
            <p className="t-meta">
              {REPLIES.map((reply) => reply.name).join(", ")}
            </p>
          </div>
          <p className="t-score">{REPLIES.length}</p>
        </article>
      )}
      <article className="s-group-row s-row">
        <div>
          <h3 className="t-head">{LEAD.name}</h3>
          <p className="t-meta">
            {LEAD.kind} · {LEAD.place}
          </p>
          <p className="s-tags">
            <Badge variant="destructive">{urgent()} urgent</Badge>
          </p>
        </div>
        <p className="s-score">
          <span className="t-score">{LEAD.score}</span>
          <span className="t-meta">audit score</span>
        </p>
      </article>
      <article className="s-group-row s-row">
        <div>
          <h3 className="t-head">This month</h3>
          <p className="s-tags">
            <Badge variant="secondary">{EARNINGS.paid} paid</Badge>
            <Badge variant="destructive">{EARNINGS.due} due</Badge>
          </p>
        </div>
        <p className="t-score">{formatCents(EARNINGS.totalCents)}</p>
      </article>
    </section>
  )
}

/** C: one segment per draft, filled left to right as they go out. */
function Progress({ sent }: { sent: readonly string[] }) {
  const done = sent.length
  const left = DRAFTS.length - done
  return (
    <section className="s-block s-frost" aria-label="Progress">
      <div className="s-row">
        <h2 className="t-head">
          {done} of {DRAFTS.length} sent
        </h2>
        <p className="t-meta">
          {left === 0 ? "Done for today" : `${left} to go`}
        </p>
      </div>
      <div className="s-bar" aria-hidden="true">
        {DRAFTS.map((draft, index) => (
          <span key={draft.id} data-on={index < done ? "" : undefined} />
        ))}
      </div>
    </section>
  )
}

/** D: the month across the top, the lead and the replies side by side. */
function Tiles({ clear }: { clear: boolean }) {
  return (
    <div className="s-tiles">
      <Earnings wide />
      <article
        className="s-block s-frost s-tile"
        data-wide={clear ? "" : undefined}
      >
        <p className="t-meta">Audit score</p>
        <p className="t-score">{LEAD.score}</p>
        <h2 className="t-head">{LEAD.name}</h2>
        <p className="s-tags">
          <Badge variant="destructive">{urgent()} urgent</Badge>
        </p>
      </article>
      {clear ? null : (
        <article className="s-block s-frost s-tile">
          <p className="t-meta">New replies</p>
          <p className="t-score">{REPLIES.length}</p>
          <h2 className="t-head">
            {REPLIES.map((reply) => reply.name.split(" ")[0]).join(", ")}
          </h2>
        </article>
      )}
    </div>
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
  return (
    <article className="s-block s-frost s-row">
      <div>
        <h2 className="t-head">{LEAD.name}</h2>
        <p className="t-meta">
          {LEAD.kind} · {LEAD.place}
        </p>
        <p className="s-tags">
          <Badge variant="destructive">{urgent()} urgent</Badge>
        </p>
      </div>
      <p className="s-score">
        <span className="t-score">{LEAD.score}</span>
        <span className="t-meta">audit score</span>
      </p>
    </article>
  )
}

function Earnings({ wide = false }: { wide?: boolean }) {
  return (
    <article className="s-block s-frost" data-wide={wide ? "" : undefined}>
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
function TodaySkeleton({ layout }: { layout: Layout }) {
  return (
    <div className="s-content s-loading" aria-busy="true">
      <output className="s-vh">Loading Today</output>
      {layout === "focus" ? (
        <>
          <div className="s-deck" data-behind="2">
            <div className="s-deck-stack">
              <SkeletonDrafts rows={1} />
            </div>
          </div>
          <SkeletonRows />
        </>
      ) : null}
      {layout === "glance" ? (
        <>
          <div className="s-tiles">
            <div className="s-block s-frost s-skel-row" data-wide="">
              <Skeleton w="s-w-30" />
              <Skeleton shape="hero" w="s-w-60" />
              <div className="s-tags">
                <Skeleton shape="pill" w="s-w-15" />
                <Skeleton shape="pill" w="s-w-15" />
              </div>
            </div>
            {[0, 1].map((tile) => (
              <div key={tile} className="s-block s-frost s-skel-row">
                <Skeleton w="s-w-60" />
                <Skeleton shape="hero" w="s-w-30" />
                <Skeleton shape="title" w="s-w-85" />
              </div>
            ))}
          </div>
          <SkeletonDrafts rows={1} />
        </>
      ) : null}
      {layout === "list" || layout === "progress" ? (
        <>
          {layout === "progress" ? (
            <div className="s-block s-frost s-skel-row">
              <Skeleton shape="title" w="s-w-40" />
              <Skeleton />
            </div>
          ) : null}
          <SkeletonDrafts rows={2} />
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
        </>
      ) : null}
    </div>
  )
}

function SkeletonDrafts({ rows }: { rows: number }) {
  return (
    <div className="s-block s-frost s-group">
      <Skeleton shape="title" w="s-w-30" />
      {Array.from({ length: rows }, (_, row) => (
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
  )
}

function SkeletonRows() {
  return (
    <div className="s-block s-frost s-group">
      <Skeleton shape="title" w="s-w-30" />
      {[0, 1, 2].map((row) => (
        <div key={row} className="s-group-row s-row">
          <div className="s-skel-row s-w-60">
            <Skeleton shape="title" w="s-w-70" />
            <Skeleton w="s-w-50" />
          </div>
          <Skeleton shape="hero" w="s-w-15" />
        </div>
      ))}
    </div>
  )
}
