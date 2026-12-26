// A line of a lead's history. Any module can write one (addLeadEvent).
import { InfoIcon, NotePencilIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"
import type { LeadEvent } from "../../contract"
import { ago } from "../list/words"
import { inside } from "./section"
import { ourPage } from "./words"

export function Happened({ one, now }: { one: LeadEvent; now: number }) {
  const { type, title, detail, at } = one
  const url = ourPage(one.url)
  const EventIcon = type.startsWith("leads.") ? NotePencilIcon : InfoIcon
  return (
    <div
      id={one.eventId}
      tabIndex={-1}
      className={cn(inside, "flex items-start gap-3")}
    >
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand/16 text-brand">
        <EventIcon aria-hidden="true" className="size-4" />
      </span>
      <div className="min-w-0 flex-1 pt-1 wrap-anywhere">
        <p className="text-body-strong">{title}</p>
        {detail ? <p className="text-meta">{detail}</p> : null}
        <p className="flex flex-wrap items-center gap-x-3 text-meta text-muted-foreground">
          {ago(at, now)}
          {url ? (
            <Link
              to={url}
              className={cn(
                focusRing,
                "inline-flex min-h-11 min-w-11 items-center rounded-lg text-brand underline-offset-4 hover:underline"
              )}
            >
              Open<span className="sr-only"> {title}</span>
            </Link>
          ) : null}
        </p>
      </div>
    </div>
  )
}
