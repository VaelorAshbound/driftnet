// DN-11 prototype: the content (step 7, B Grouped). One glass card per kind
// of thing, its rows split by a hairline, a count above each group. A
// draft's actions are step 6's C: Send takes the width, Edit is a round
// pencil that opens the sheet (step 8). A sent draft folds away while its
// toast offers Undo (step 9).
import {
  DRAFTS,
  EARNINGS,
  LEAD,
  REPLIES,
  formatCents,
  type Draft,
} from "./data"
import { ActionIcon } from "./icons"

export function Content({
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
    <>
      <section className="s-block s-frost s-group" aria-label="Drafts">
        <h2 className="t-meta s-group-head">
          {waiting === 0
            ? "All drafts sent"
            : `${waiting} draft${waiting === 1 ? "" : "s"} waiting`}
        </h2>
        {DRAFTS.map((draft) => (
          <article
            key={draft.id}
            className="s-group-row"
            data-sent={sent.includes(draft.id) ? "" : undefined}
            inert={sent.includes(draft.id)}
          >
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
      </section>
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
    </>
  )
}
