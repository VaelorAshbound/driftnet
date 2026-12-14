// DN-11 prototype, step 7: the content card. The same items (three drafts,
// two replies, a lead, the month's earnings) drawn four ways (stage.css,
// .card-a to -d). Buttons are step 6's C: Send takes the width, Edit is a
// round pencil.
import {
  DRAFTS,
  EARNINGS,
  LEAD,
  REPLIES,
  formatCents,
  type Draft,
  type Reply,
} from "./data"
import { ActionIcon } from "./icons"

export type Card = "a" | "b" | "c" | "d"

function Actions() {
  return (
    <div className="s-actions s-actions-wide">
      <button type="button" className="s-btn s-btn-main">
        Send
      </button>
      <button type="button" className="s-round s-btn-quiet" aria-label="Edit">
        <ActionIcon name="pencil" />
      </button>
    </div>
  )
}

/** "Dr. Mark Ellery" → "ME". */
function initials(name: string): string {
  const words = name.replace(/^Dr\.\s+/, "").split(/\s+/)
  const first = words[0]?.[0] ?? ""
  const last = words.length > 1 ? (words.at(-1)?.[0] ?? "") : ""
  return (first + last).toUpperCase()
}

/** One of the wallpaper's three hues, the same one for the same name. */
function hue(name: string): number {
  let sum = 0
  for (const char of name) sum += char.charCodeAt(0)
  return sum % 3
}

function Avatar({ name }: { name: string }) {
  return (
    <span className={`s-avatar s-hue-${hue(name)}`} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

function DraftBody({ draft, card }: { draft: Draft; card: Card }) {
  if (card === "d") {
    return (
      <>
        <p className="t-meta">{draft.company}</p>
        <p className="t-body t-lead">{draft.subject}</p>
        <Actions />
      </>
    )
  }
  const head =
    card === "c" ? (
      <div className="s-who">
        <Avatar name={draft.contact} />
        <div>
          <h3 className="t-head">{draft.contact}</h3>
          <p className="t-meta">{draft.company}</p>
        </div>
      </div>
    ) : (
      <>
        {card === "a" ? <p className="t-meta">Draft</p> : null}
        <h3 className="t-head">
          {draft.contact} · {draft.company}
        </h3>
      </>
    )
  return (
    <>
      {head}
      <p className="t-body t-lead">{draft.subject}</p>
      <p className="t-body t-two">{draft.preview}</p>
      <Actions />
    </>
  )
}

function ReplyBody({ reply, card }: { reply: Reply; card: Card }) {
  if (card === "c") {
    return (
      <div className="s-who s-who-top">
        <Avatar name={reply.name} />
        <div>
          <h3 className="t-head">{reply.name}</h3>
          <p className="t-meta">
            {reply.company} · {reply.age}
          </p>
          <p className="t-body s-gap">{reply.snippet}</p>
        </div>
      </div>
    )
  }
  return (
    <>
      <p className="t-meta">
        {card === "a" ? "Reply · " : null}
        {reply.name}, {reply.company}
      </p>
      <p className={`t-body${card === "d" ? " t-one" : ""}`}>{reply.snippet}</p>
    </>
  )
}

function LeadCard({ card }: { card: Card }) {
  return (
    <article className="s-block s-frost s-row">
      <div className={card === "c" ? "s-who" : undefined}>
        {card === "c" ? <Avatar name={LEAD.name} /> : null}
        <div>
          <h2 className="t-head">{LEAD.name}</h2>
          <p className="t-meta">
            {LEAD.kind} · {LEAD.place}
          </p>
        </div>
      </div>
      <p className="s-score">
        <span className="t-score">{LEAD.score}</span>
        <span className="t-meta">audit score</span>
      </p>
    </article>
  )
}

function EarningsCard() {
  return (
    <article className="s-block s-frost">
      <p className="t-meta">This month</p>
      <p className="t-hero">{formatCents(EARNINGS.totalCents)}</p>
      <p className="t-meta">
        {EARNINGS.paid} paid, {EARNINGS.due} due
      </p>
    </article>
  )
}

export function Content({ card }: { card: Card }) {
  if (card === "b") {
    // Grouped: one glass card per kind of thing, rows split by a hairline.
    return (
      <>
        <section className="s-block s-frost s-group" aria-label="Drafts">
          <h2 className="t-meta s-group-head">
            {DRAFTS.length} drafts waiting
          </h2>
          {DRAFTS.map((draft) => (
            <article key={draft.id} className="s-group-row">
              <DraftBody draft={draft} card={card} />
            </article>
          ))}
        </section>
        <section className="s-block s-frost s-group" aria-label="Replies">
          <h2 className="t-meta s-group-head">{REPLIES.length} new replies</h2>
          {REPLIES.map((reply) => (
            <article key={reply.id} className="s-group-row">
              <ReplyBody reply={reply} card={card} />
            </article>
          ))}
        </section>
        <LeadCard card={card} />
        <EarningsCard />
      </>
    )
  }
  return (
    <>
      {DRAFTS.map((draft) => (
        <article key={draft.id} className="s-block s-frost">
          <DraftBody draft={draft} card={card} />
        </article>
      ))}
      {REPLIES.map((reply) => (
        <article key={reply.id} className="s-block s-frost">
          <ReplyBody reply={reply} card={card} />
        </article>
      ))}
      <LeadCard card={card} />
      <EarningsCard />
    </>
  )
}
