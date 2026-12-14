// DN-11 prototype, variant 1: Harbor. Axis: calm, glanceable summary.
// Grouped cards on a still surface, a floating glass capsule with a lens
// that springs between tabs, a large title that hands off to a glass top bar.
import { useEffect, useRef, useState } from "react"
import {
  EARNINGS,
  NEXT_RUN,
  TABS,
  TAB_EMPTY,
  TODAY_LABEL,
  formatCents,
  splitCents,
  useLeaving,
  useToday,
  type Draft,
  type Lead,
  type Reply,
  type Today,
} from "./data"
import type { VariantProps } from "./types"
import { CheckIcon, TabIcon } from "./icons"
import { Sheet } from "./sheet"

export function Harbor({ demo, theme }: VariantProps) {
  const today = useToday(demo)
  const [scrolled, setScrolled] = useState(false)
  const [reply, setReply] = useState<Reply | null>(null)
  const [audit, setAudit] = useState(false)
  const sentinel = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const element = sentinel.current
    if (!element) return
    const observer = new IntersectionObserver(([entry]) =>
      setScrolled(entry ? !entry.isIntersecting : false)
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const tabIndex = TABS.findIndex((tab) => tab.id === today.tab)
  const title = TABS[tabIndex]?.label ?? "Today"

  return (
    <div className="v-harbor" data-theme={theme}>
      <div className="h-app">
        <header className="h-top" data-scrolled={scrolled ? "" : undefined}>
          <span className="h-top-title" aria-hidden={!scrolled}>
            {title}
          </span>
        </header>

        <main className="h-main">
          <div className="h-hero">
            <h1>{title}</h1>
            {today.tab === "today" && <p>{TODAY_LABEL}</p>}
          </div>
          <div ref={sentinel} className="h-sentinel" />

          {today.tab !== "today" ? (
            <EmptyTab tab={today.tab} />
          ) : today.loading ? (
            <Skeleton />
          ) : (
            <TodayContent
              today={today}
              onReply={setReply}
              onAudit={() => setAudit(true)}
            />
          )}
        </main>

        <nav className="h-tabs" aria-label="Main">
          <span className="h-lens" data-i={tabIndex} aria-hidden="true" />
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="h-tab"
              aria-current={tab.id === today.tab ? "page" : undefined}
              onClick={() => today.setTab(tab.id)}
            >
              <TabIcon id={tab.id} />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <output className="h-toast-slot">
          {today.toast && (
            <div key={today.toast.key} className="h-toast">
              <span>{today.toast.text}</span>
              <button type="button" onClick={today.undo}>
                Undo
              </button>
            </div>
          )}
        </output>
      </div>

      <Sheet
        className="h-sheet"
        label={reply ? `Reply from ${reply.name}` : "Reply"}
        open={reply !== null}
        onClose={() => setReply(null)}
      >
        {reply && (
          <ReplyDetail
            reply={reply}
            onHandled={() => {
              today.handle(reply.id)
              setReply(null)
            }}
          />
        )}
      </Sheet>
      <Sheet
        className="h-sheet"
        label="Audit"
        open={audit}
        onClose={() => setAudit(false)}
      >
        {today.lead && (
          <AuditDetail lead={today.lead} onClose={() => setAudit(false)} />
        )}
      </Sheet>
    </div>
  )
}

function TodayContent({
  today,
  onReply,
  onAudit,
}: {
  today: Today
  onReply: (reply: Reply) => void
  onAudit: () => void
}) {
  const leaving = useLeaving(320)
  return (
    <div className="h-sections">
      <Earnings />

      {today.done ? (
        <section className="h-win" aria-labelledby="h-win-title">
          <div className="h-win-mark" aria-hidden="true">
            <CheckIcon size={30} />
          </div>
          <h2 id="h-win-title">You're all caught up</h2>
          <p>
            Every draft is out and every reply handled. Driftnet looks for new
            leads tonight at {NEXT_RUN}.
          </p>
        </section>
      ) : (
        <>
          {today.drafts.length > 0 && (
            <section aria-labelledby="h-drafts">
              <div className="h-sec-head">
                <h2 id="h-drafts">Ready to send</h2>
                <span className="h-count">{today.drafts.length}</span>
              </div>
              {today.drafts.map((draft) => (
                <div
                  key={draft.id}
                  className="h-collapse"
                  data-leaving={leaving.isLeaving(draft.id) ? "" : undefined}
                >
                  <div>
                    <DraftCard
                      draft={draft}
                      onApprove={() =>
                        leaving.leave(draft.id, () => today.approve(draft.id))
                      }
                      onSkip={() => today.skip(draft.id)}
                    />
                  </div>
                </div>
              ))}
            </section>
          )}

          {today.replies.length > 0 && (
            <section aria-labelledby="h-replies">
              <div className="h-sec-head">
                <h2 id="h-replies">New replies</h2>
                <span className="h-count">{today.replies.length}</span>
              </div>
              <ul className="h-group">
                {today.replies.map((reply) => (
                  <li key={reply.id}>
                    <button
                      type="button"
                      className="h-reply"
                      onClick={() => onReply(reply)}
                    >
                      <span className="h-avatar" aria-hidden="true">
                        {reply.initials}
                      </span>
                      <span className="h-reply-text">
                        <span className="h-reply-name">
                          {reply.name}
                          <span className="h-muted"> · {reply.company}</span>
                        </span>
                        <span className="h-reply-snippet">{reply.snippet}</span>
                      </span>
                      <span className="h-reply-time">{reply.received}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}

      {today.lead && (
        <LeadCard
          lead={today.lead}
          onAudit={onAudit}
          onSkip={today.dismissLead}
        />
      )}
    </div>
  )
}

function Earnings() {
  const total = splitCents(EARNINGS.totalCents)
  const highest = Math.max(...EARNINGS.weeksCents)
  return (
    <section className="h-card h-earn" aria-labelledby="h-earn-title">
      <h2 id="h-earn-title" className="h-label">
        {EARNINGS.month} so far
      </h2>
      <div className="h-earn-row">
        <p className="h-amount">
          {total.whole}
          <span className="h-cents">{total.cents}</span>
        </p>
        <svg
          className="h-spark"
          viewBox="0 0 76 40"
          aria-hidden="true"
          focusable="false"
        >
          {EARNINGS.weeksCents.map((cents, index) => {
            const height = Math.max(4, (cents / highest) * 36)
            return (
              <rect
                key={index}
                x={index * 20}
                y={40 - height}
                width="14"
                height={height}
                rx="4"
              />
            )
          })}
        </svg>
      </div>
      <p className="h-earn-meta">
        <span className="h-pill">+{EARNINGS.changePercent}% on November</span>
        <span>
          {EARNINGS.paid} paid · {formatCents(EARNINGS.dueCents)} due
        </span>
      </p>
    </section>
  )
}

function DraftCard({
  draft,
  onApprove,
  onSkip,
}: {
  draft: Draft
  onApprove: () => void
  onSkip: () => void
}) {
  return (
    <article className="h-card h-draft" aria-label={draft.company}>
      <div className="h-draft-head">
        <span className="h-avatar h-avatar-square" aria-hidden="true">
          {draft.company.charAt(0)}
        </span>
        <div className="h-draft-who">
          <h3>{draft.company}</h3>
          <p>
            to {draft.contact} · {draft.channel}
          </p>
        </div>
        <span
          className="h-chip"
          data-tone={draft.score === undefined ? "info" : "warn"}
        >
          {draft.score === undefined ? draft.source : `Audit ${draft.score}`}
        </span>
      </div>
      <p className="h-subject">{draft.subject}</p>
      <p className="h-preview">{draft.preview}</p>
      <div className="h-actions">
        <button
          type="button"
          className="h-btn h-btn-primary"
          onClick={onApprove}
        >
          Approve &amp; send
        </button>
        <button type="button" className="h-btn" onClick={onSkip}>
          Later
        </button>
      </div>
    </article>
  )
}

function LeadCard({
  lead,
  onAudit,
  onSkip,
}: {
  lead: Lead
  onAudit: () => void
  onSkip: () => void
}) {
  return (
    <section aria-labelledby="h-lead">
      <div className="h-sec-head">
        <h2 id="h-lead">Worth a look</h2>
      </div>
      <article className="h-card h-lead">
        <div className="h-lead-head">
          <ScoreRing score={lead.score} />
          <div>
            <h3>{lead.name}</h3>
            <p className="h-muted">
              {lead.kind} · {lead.place}
            </p>
          </div>
        </div>
        <ul className="h-issues">
          {lead.issues.map((issue) => (
            <li key={issue.label} data-severity={issue.severity}>
              {issue.label}
            </li>
          ))}
        </ul>
        <div className="h-actions">
          <button
            type="button"
            className="h-btn h-btn-tinted"
            onClick={onAudit}
          >
            Open audit
          </button>
          <button type="button" className="h-btn" onClick={onSkip}>
            Skip
          </button>
        </div>
      </article>
    </section>
  )
}

function ScoreRing({ score }: { score: number }) {
  const circumference = 2 * Math.PI * 26
  return (
    <div className="h-ring">
      <svg viewBox="0 0 64 64" aria-hidden="true" focusable="false">
        <circle className="h-ring-track" cx="32" cy="32" r="26" />
        <circle
          className="h-ring-value"
          cx="32"
          cy="32"
          r="26"
          strokeDasharray={`${(score / 100) * circumference} ${circumference}`}
        />
      </svg>
      <span aria-hidden="true">{score}</span>
      <span className="h-visually-hidden">Audit score {score} of 100</span>
    </div>
  )
}

function ReplyDetail({
  reply,
  onHandled,
}: {
  reply: Reply
  onHandled: () => void
}) {
  return (
    <div className="h-sheet-body">
      <div className="h-sheet-head">
        <span className="h-avatar" aria-hidden="true">
          {reply.initials}
        </span>
        <div>
          <h2>{reply.name}</h2>
          <p className="h-muted">
            {reply.company} · {reply.received}
          </p>
        </div>
      </div>
      <p className="h-sheet-text">{reply.body}</p>
      <div className="h-actions">
        <button
          type="button"
          className="h-btn h-btn-primary"
          onClick={onHandled}
        >
          Mark handled
        </button>
      </div>
    </div>
  )
}

function AuditDetail({ lead, onClose }: { lead: Lead; onClose: () => void }) {
  return (
    <div className="h-sheet-body">
      <div className="h-sheet-head">
        <ScoreRing score={lead.score} />
        <div>
          <h2>{lead.name}</h2>
          <p className="h-muted">Audited this morning</p>
        </div>
      </div>
      <ul className="h-bars">
        {lead.categories.map((category) => (
          <li key={category.label}>
            <span>{category.label}</span>
            <span className="h-bar" aria-hidden="true">
              <span data-score={Math.round(category.score / 10) * 10} />
            </span>
            <span className="h-bar-value">{category.score}</span>
          </li>
        ))}
      </ul>
      <div className="h-actions">
        <button type="button" className="h-btn" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  )
}

function EmptyTab({ tab }: { tab: Exclude<Today["tab"], "today"> }) {
  const copy = TAB_EMPTY[tab]
  return (
    <section className="h-card h-empty" aria-labelledby="h-empty-title">
      <div className="h-win-mark" aria-hidden="true">
        <TabIcon id={tab} size={28} />
      </div>
      <h2 id="h-empty-title">{copy.title}</h2>
      <p>{copy.body}</p>
    </section>
  )
}

function Skeleton() {
  return (
    <div className="h-sections" aria-busy="true">
      <output className="h-visually-hidden">Loading Today</output>
      <div className="h-card h-skel h-skel-earn" aria-hidden="true" />
      <div className="h-skel-line h-skel-short" aria-hidden="true" />
      <div className="h-card h-skel h-skel-draft" aria-hidden="true" />
      <div className="h-card h-skel h-skel-draft" aria-hidden="true" />
    </div>
  )
}
