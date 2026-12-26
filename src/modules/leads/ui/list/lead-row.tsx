// One lead in the list: who, where it was seen and when, what it said.
import {
  ArrowSquareOutIcon,
  BookmarkSimpleIcon,
  ChatCircleIcon,
  HourglassIcon,
  IntersectIcon,
  PaperPlaneTiltIcon,
  TrophyIcon,
  XCircleIcon,
  XIcon,
} from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { Badge } from "#/components/ui/badge"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"
import type { LeadRow, LeadStatus } from "../../contract"
import { titleOf } from "./places"
import { ago, leaves, linkOf, marked, siteOf } from "./words"

const STATUS = {
  saved: { name: "Saved", Icon: BookmarkSimpleIcon },
  contacted: { name: "Contacted", Icon: PaperPlaneTiltIcon },
  talking: { name: "Talking", Icon: ChatCircleIcon },
  won: { name: "Won", Icon: TrophyIcon },
  lost: { name: "Lost", Icon: XCircleIcon },
  dismissed: { name: "Dismissed", Icon: XIcon },
} satisfies Record<Exclude<LeadStatus, "new">, object>

export const seenAt = ({ newest, lastSeenAt }: LeadRow, at: number) =>
  `${newest.sourceName} · ${ago(lastSeenAt, at)}`

export function Row({
  lead,
  at,
  words,
  children,
  note,
}: {
  lead: LeadRow
  at: number
  words: string
  /** At its end: what can be decided. */
  children?: ReactNode
  /** Under it: what went wrong with that. */
  note?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start gap-x-2 gap-y-3 pt-3 pr-2 pb-1 pl-4 transition-colors hover:bg-accent/50">
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1 pt-0.5">
        <h2
          id={titleOf(lead.leadId)}
          className="line-clamp-2 text-body-strong wrap-anywhere"
        >
          <Marked text={lead.name} words={words} />
        </h2>
        <p className="text-meta text-muted-foreground">{seenAt(lead, at)}</p>
        {lead.newest.line ? (
          <p className="line-clamp-1 wrap-anywhere">{lead.newest.line}</p>
        ) : null}
        <Marks lead={lead} at={at} />
        <Site lead={lead} words={words} />
      </div>
      {children}
      {note}
    </div>
  )
}

function Marked({ text, words }: { text: string; words: string }) {
  const [before, found, after] = marked(text, words)
  if (!found) return text
  return (
    <>
      {before}
      <mark className="mx-px rounded-[0.15em] px-[0.15em] py-px bg-brand text-brand-foreground">
        {found}
      </mark>
      {after}
    </>
  )
}

export function Marks({ lead, at }: { lead: LeadRow; at: number }) {
  const { status, hasQuestion, leavesAt } = lead
  const shown = status === "new" ? undefined : STATUS[status]
  if (!shown && !hasQuestion && !leavesAt) return null
  return (
    <p className="flex flex-wrap gap-1.5">
      {shown ? (
        <Badge variant="secondary">
          <shown.Icon aria-hidden="true" />
          {shown.name}
        </Badge>
      ) : null}
      {hasQuestion ? (
        <Badge>
          <IntersectIcon aria-hidden="true" />
          Same as another?
        </Badge>
      ) : null}
      {leavesAt ? (
        <Badge variant="outline">
          <HourglassIcon aria-hidden="true" />
          {leaves(leavesAt, at)}
        </Badge>
      ) : null}
    </p>
  )
}

/** Their website, in a new tab: 44px high, on a line of its own. */
export function Site({ lead, words = "" }: { lead: LeadRow; words?: string }) {
  const site = siteOf(lead)
  const link = linkOf(lead)
  if (!site || !link)
    return (
      <p className="flex min-h-11 items-center text-meta text-muted-foreground">
        No website yet
      </p>
    )
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${site}, opens ${lead.name}’s website in a new tab`}
      className={cn(
        focusRing,
        "inline-flex min-h-11 max-w-full items-center gap-1 rounded-lg text-meta text-brand underline-offset-4 hover:underline"
      )}
    >
      <span className="min-w-0 truncate">
        <Marked text={site} words={words} />
      </span>
      <ArrowSquareOutIcon aria-hidden="true" className="size-4 shrink-0" />
    </a>
  )
}
