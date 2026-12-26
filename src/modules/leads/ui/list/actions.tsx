// What can be decided about a lead in the list, and what went wrong with it
// (DN-70). What a decision does: decide.ts.
import {
  ArrowCounterClockwiseIcon,
  BookmarkSimpleIcon,
  InfoIcon,
  WarningCircleIcon,
  XIcon,
} from "@phosphor-icons/react"
import { Button } from "#/components/ui/button"
import { cn } from "#/lib/utils"
import { OFFLINE_WHY } from "#/modules/foundation/client"
import type { LeadRow, LeadStatus } from "../../contract"
import type { LeadsPage, LeadsState } from "./leads-page"
import type { Note } from "./state"
import { actionsOf } from "./words"

const SAVE = {
  name: "Save",
  Icon: BookmarkSimpleIcon,
  variant: "secondary",
} as const
const DISMISS = { name: "Dismiss", Icon: XIcon, variant: "ghost" } as const
const BRING_BACK = {
  name: "Bring back",
  Icon: ArrowCounterClockwiseIcon,
  variant: "secondary",
} as const

function lookOf(to: LeadStatus) {
  if (to === "new") return BRING_BACK
  return to === "dismissed" ? DISMISS : SAVE
}

type Props = {
  page: Pick<LeadsPage, "decide">
  state: Pick<LeadsState, "offline" | "notes">
  lead: LeadRow
}

/** What a tap starts, and doesn't wait for. */
export const decision =
  (page: Props["page"], { leadId }: LeadRow, to: LeadStatus) =>
  () =>
    void page.decide(leadId, to)

/** Save and Dismiss, or what this view has in their place. */
export function Actions({ page, state: { offline }, lead }: Props) {
  const actions = actionsOf(lead)
  if (actions.length === 0) return null
  return (
    <div className="flex shrink-0 flex-col gap-2">
      {actions.map((to) => {
        const { name, Icon, variant } = lookOf(to)
        const isBack = to === "new"
        return (
          <Button
            key={to}
            type="button"
            // An arrow that turns back says too little by itself.
            size={isBack ? "sm" : "icon-sm"}
            variant={variant}
            aria-label={`${name} ${lead.name}`}
            title={name}
            disabled={offline}
            focusableWhenDisabled
            aria-describedby={offline ? OFFLINE_WHY : undefined}
            onClick={decision(page, lead, to)}
          >
            <Icon aria-hidden="true" />
            {isBack ? name : null}
          </Button>
        )
      })}
    </div>
  )
}

const WHY: Record<Note["kind"], string> = {
  failed: "That didn’t reach Driftnet. Nothing changed.",
  silent: "No answer from Driftnet. It may be done already.",
  changed: "It changed on another device. This is how it is now.",
}

/** What went wrong with the last decision, on the row it is about. */
export function RowNote({ page, state: { notes, offline }, lead }: Props) {
  const note = notes[lead.leadId]
  if (!note) return null
  const { kind, to } = note
  const isChanged = kind === "changed"
  const Icon = isChanged ? InfoIcon : WarningCircleIcon
  return (
    <div
      role="alert"
      className="flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-glass-solid py-1 pr-1 pl-3 text-meta"
    >
      <span
        className={cn(
          "flex min-h-11 items-center gap-1.5",
          !isChanged && "text-destructive"
        )}
      >
        <Icon aria-hidden="true" className="size-5 shrink-0" />
        {WHY[kind]}
      </span>
      {isChanged ? null : (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="ml-auto"
          disabled={offline}
          focusableWhenDisabled
          aria-describedby={offline ? OFFLINE_WHY : undefined}
          onClick={decision(page, lead, to)}
        >
          Try again
        </Button>
      )}
    </div>
  )
}
