// DN-11 prototype, variant 2: Ledger. Axis: dense, data-first.
// One queue of rows (drafts and replies together), numbers in mono, edge-
// anchored glass bars, rows that open in place instead of sheets. Motion is
// short and functional.
import { useState } from "react"
import {
  EARNINGS,
  NEXT_RUN,
  TABS,
  TAB_EMPTY,
  TODAY_LABEL,
  formatCents,
  useLeaving,
  useToday,
  type Draft,
  type Lead,
  type Reply,
  type Today,
} from "./data"
import type { VariantProps } from "./types"
import { CheckIcon, TabIcon } from "./icons"

type Row =
  | { kind: "draft"; id: string; draft: Draft }
  | { kind: "reply"; id: string; reply: Reply }

export function Ledger({ demo, theme }: VariantProps) {
  const today = useToday(demo)
  const tabIndex = TABS.findIndex((tab) => tab.id === today.tab)
  const title = TABS[tabIndex]?.label ?? "Today"

  return (
    <div className="v-ledger" data-theme={theme}>
      <div className="l-app">
        <header className="l-top">
          <h1>{title}</h1>
          <p>{TODAY_LABEL}</p>
        </header>

        <main className="l-main">
          {today.tab !== "today" ? (
            <EmptyTab tab={today.tab} />
          ) : today.loading ? (
            <Skeleton />
          ) : (
            <TodayContent today={today} />
          )}
        </main>

        <nav className="l-tabs" aria-label="Main">
          <span className="l-mark" data-i={tabIndex} aria-hidden="true" />
          {TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className="l-tab"
              aria-current={tab.id === today.tab ? "page" : undefined}
              onClick={() => today.setTab(tab.id)}
            >
              <TabIcon id={tab.id} size={22} />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        <output className="l-toast-slot">
          {today.toast && (
            <div key={today.toast.key} className="l-toast">
              <CheckIcon size={18} />
              <span>{today.toast.text}</span>
              <button type="button" onClick={today.undo}>
                Undo
              </button>
            </div>
          )}
        </output>
      </div>
    </div>
  )
}

function TodayContent({ today }: { today: Today }) {
  const [open, setOpen] = useState<string | null>(null)
  const leaving = useLeaving(220)
  const rows: Row[] = [
    ...today.replies.map((reply) => ({
      kind: "reply" as const,
      id: reply.id,
      reply,
    })),
    ...today.drafts.map((draft) => ({
      kind: "draft" as const,
      id: draft.id,
      draft,
    })),
  ]
  const toggle = (id: string) => setOpen(open === id ? null : id)

  return (
    <div className="l-sections">
      <Figures today={today} />

      <section aria-labelledby="l-queue">
        <div className="l-head">
          <h2 id="l-queue">Queue</h2>
          <span className="l-num">{rows.length} waiting</span>
        </div>
        {today.done ? (
          <div className="l-clear">
            <CheckIcon size={20} />
            <div>
              <p className="l-clear-title">Queue clear</p>
              <p className="l-dim">
                Nothing waits on you. Next fetch {NEXT_RUN}, 14 leads queued.
              </p>
            </div>
          </div>
        ) : (
          <ul className="l-rows">
            {rows.map((row) => (
              <li
                key={row.id}
                className="l-row"
                data-open={open === row.id ? "" : undefined}
                data-leaving={leaving.isLeaving(row.id) ? "" : undefined}
              >
                {row.kind === "draft" ? (
                  <DraftRow
                    draft={row.draft}
                    open={open === row.id}
                    onToggle={() => toggle(row.id)}
                    onSend={() =>
                      leaving.leave(row.id, () => today.approve(row.id))
                    }
                  />
                ) : (
                  <ReplyRow
                    reply={row.reply}
                    open={open === row.id}
                    onToggle={() => toggle(row.id)}
                    onDone={() =>
                      leaving.leave(row.id, () => today.handle(row.id))
                    }
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {today.lead && <LeadBlock lead={today.lead} onSkip={today.dismissLead} />}
    </div>
  )
}

function Figures({ today }: { today: Today }) {
  const figures = [
    { label: "Earned", value: formatCents(EARNINGS.totalCents), tone: "up" },
    { label: "Due", value: formatCents(EARNINGS.dueCents) },
    { label: "Drafts", value: String(today.drafts.length) },
    { label: "Replies", value: String(today.replies.length) },
  ]
  return (
    <section aria-label={`${EARNINGS.month} figures`}>
      <dl className="l-figures">
        {figures.map((figure) => (
          <div key={figure.label} className="l-figure">
            <dt>{figure.label}</dt>
            <dd className="l-num">{figure.value}</dd>
          </div>
        ))}
      </dl>
      <p className="l-dim l-figures-note">
        {EARNINGS.month}: {EARNINGS.paid} paid, {EARNINGS.due} due,{" "}
        <span className="l-up">+{EARNINGS.changePercent}%</span> on November
      </p>
    </section>
  )
}

function DraftRow({
  draft,
  open,
  onToggle,
  onSend,
}: {
  draft: Draft
  open: boolean
  onToggle: () => void
  onSend: () => void
}) {
  return (
    <>
      <div className="l-row-line">
        <button
          type="button"
          className="l-row-main"
          aria-expanded={open}
          onClick={onToggle}
        >
          <span className="l-tag" data-kind="draft">
            Draft
          </span>
          <span className="l-row-text">
            <span className="l-row-title">{draft.company}</span>
            <span className="l-dim l-row-sub">{draft.subject}</span>
          </span>
          {draft.score !== undefined && (
            <span className="l-num l-score" aria-label={`Audit ${draft.score}`}>
              {draft.score}
            </span>
          )}
        </button>
        <button type="button" className="l-act l-act-primary" onClick={onSend}>
          Send
        </button>
      </div>
      <div className="l-detail">
        <div>
          <p className="l-dim">
            To {draft.contact} · {draft.channel} · {draft.source}
          </p>
          <p>{draft.preview}</p>
        </div>
      </div>
    </>
  )
}

function ReplyRow({
  reply,
  open,
  onToggle,
  onDone,
}: {
  reply: Reply
  open: boolean
  onToggle: () => void
  onDone: () => void
}) {
  return (
    <>
      <div className="l-row-line">
        <button
          type="button"
          className="l-row-main"
          aria-expanded={open}
          onClick={onToggle}
        >
          <span className="l-tag" data-kind="reply">
            Reply
          </span>
          <span className="l-row-text">
            <span className="l-row-title">
              {reply.name}, {reply.company}
            </span>
            <span className="l-dim l-row-sub">{reply.snippet}</span>
          </span>
          <span className="l-num l-dim l-time">{reply.received}</span>
        </button>
        <button type="button" className="l-act" onClick={onDone}>
          Done
        </button>
      </div>
      <div className="l-detail">
        <div>
          <p>{reply.body}</p>
        </div>
      </div>
    </>
  )
}

function LeadBlock({ lead, onSkip }: { lead: Lead; onSkip: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <section aria-labelledby="l-lead">
      <div className="l-head">
        <h2 id="l-lead">Lead to review</h2>
        <button type="button" className="l-link" onClick={onSkip}>
          Skip
        </button>
      </div>
      <div className="l-lead" data-open={open ? "" : undefined}>
        <button
          type="button"
          className="l-lead-main"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span className="l-gauge" aria-hidden="true">
            <span data-score={Math.round(lead.score / 10) * 10} />
          </span>
          <span className="l-row-text">
            <span className="l-row-title">{lead.name}</span>
            <span className="l-dim l-row-sub">
              {lead.kind} · {lead.place}
            </span>
          </span>
          <span className="l-num l-score" aria-label={`Audit ${lead.score}`}>
            {lead.score}
          </span>
        </button>
        <ul className="l-chips">
          {lead.issues.map((issue) => (
            <li key={issue.label} data-severity={issue.severity}>
              {issue.label}
            </li>
          ))}
        </ul>
        <div className="l-detail">
          <div>
            <table className="l-table">
              <caption className="l-dim">Audit by category, out of 100</caption>
              <tbody>
                {lead.categories.map((category) => (
                  <tr key={category.label}>
                    <th scope="row">{category.label}</th>
                    <td className="l-num">{category.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  )
}

function EmptyTab({ tab }: { tab: Exclude<Today["tab"], "today"> }) {
  const copy = TAB_EMPTY[tab]
  return (
    <section className="l-empty" aria-labelledby="l-empty-title">
      <TabIcon id={tab} size={22} />
      <div>
        <h2 id="l-empty-title">{copy.title}</h2>
        <p className="l-dim">{copy.body}</p>
      </div>
    </section>
  )
}

function Skeleton() {
  return (
    <div className="l-sections" aria-busy="true">
      <output className="l-visually-hidden">Loading Today</output>
      <div className="l-figures" aria-hidden="true">
        {[0, 1, 2, 3].map((index) => (
          <div key={index} className="l-figure l-skel-box" />
        ))}
      </div>
      <div aria-hidden="true">
        {[0, 1, 2, 3, 4].map((index) => (
          <div key={index} className="l-skel-row" />
        ))}
      </div>
    </div>
  )
}
