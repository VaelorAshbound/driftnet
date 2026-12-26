// What stands in the list's place, and over it while it is narrowed.
import {
  BookmarkSimpleIcon,
  CheckCircleIcon,
  FunnelSimpleIcon,
  MagnifyingGlassIcon,
  PaperPlaneTiltIcon,
  TrophyIcon,
  XIcon,
} from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { type Click, withKey } from "#/components/shell/click"
import { Button, buttonVariants } from "#/components/ui/button"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty"
import type { LeadView } from "../../contract"
import type { LeadsPage, LeadsState } from "./leads-page"
import { addressOf, nameOf, sourceNameOf } from "./words"

/** It goes with the filter: the focus can't stay. In a new tab it stays. */
export const filterGoes = (click: Click, page: Pick<LeadsPage, "toList">) => {
  if (!withKey(click)) page.toList()
}

type Props = { page: LeadsPage; state: LeadsState }

/** Every source again: the same view, and the same words. */
const ClearFilter = ({
  page,
  state: { view, words },
  variant,
  children,
}: Props & {
  variant: "default" | "ghost"
  children: ReactNode
}) => (
  <Link
    to="/leads"
    search={addressOf({ view, sourceId: "" })}
    state={{ words }}
    resetScroll={false}
    onClick={(event) => filterGoes(event, page)}
    className={buttonVariants({
      variant,
      size: variant === "ghost" ? "sm" : "default",
    })}
  >
    {children}
  </Link>
)

/** Only while a source or a wider search is on: what, and the way out. */
export function Narrowed({ page, state }: Props) {
  const { sourceId, isEverywhere } = state
  if (!sourceId && !isEverywhere) return null
  const from = sourceId ? `Only from ${sourceNameOf(state)}` : null
  return (
    <div className="flex items-center justify-between gap-3 border-b py-1 pr-1 pl-4">
      <p className="text-meta text-muted-foreground">
        {[isEverywhere ? "In every view" : null, from]
          .filter(Boolean)
          .join(" · ")}
      </p>
      {isEverywhere ? (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={page.on.clearSearch}
        >
          Clear
        </Button>
      ) : (
        <ClearFilter page={page} state={state} variant="ghost">
          Clear
        </ClearFilter>
      )}
    </div>
  )
}

export function Nothing({ page, state }: Props) {
  const { view, words, sourceId, isEverywhere } = state
  if (words)
    return (
      <Blank
        icon={<MagnifyingGlassIcon />}
        title="Nothing found"
        action={
          <>
            {isEverywhere ? null : (
              <Button type="button" onClick={page.on.everywhere}>
                Search everywhere
              </Button>
            )}
            <Button type="button" variant="ghost" onClick={page.on.clearSearch}>
              Clear the search
            </Button>
          </>
        }
      >
        No name or website {isEverywhere ? "in any view" : `in ${nameOf(view)}`}{" "}
        has “{words}”.
      </Blank>
    )
  if (sourceId)
    return (
      <Blank
        icon={<FunnelSimpleIcon />}
        title="None from there"
        action={
          <ClearFilter page={page} state={state} variant="default">
            Clear filter
          </ClearFilter>
        }
      >
        Nobody in {nameOf(view)} came from “{sourceNameOf(state)}”.
      </Blank>
    )
  const { icon, title, text } = NOBODY[view]
  return (
    <Blank icon={icon} title={title}>
      {text}
    </Blank>
  )
}

const NOBODY: Record<
  LeadView,
  { icon: ReactNode; title: string; text: string }
> = {
  new: {
    icon: <CheckCircleIcon />,
    title: "All caught up",
    text: "You’ve decided about everyone.",
  },
  saved: {
    icon: <BookmarkSimpleIcon />,
    title: "Nothing saved yet",
    text: "Save a new lead, and it waits here until you write.",
  },
  "in-contact": {
    icon: <PaperPlaneTiltIcon />,
    title: "Nobody yet",
    text: "Whoever you write to is here until it’s won or lost.",
  },
  closed: {
    icon: <TrophyIcon />,
    title: "Nothing closed yet",
    text: "Won or lost, it ends up here.",
  },
  dismissed: {
    icon: <XIcon />,
    title: "Nobody dismissed",
    text: "Who you dismiss stays here for 30 days, then goes for good.",
  },
}

const Blank = ({
  icon,
  title,
  action,
  children,
}: {
  icon: ReactNode
  title: string
  action?: ReactNode
  children: ReactNode
}) => (
  <Empty>
    <EmptyHeader>
      <EmptyMedia aria-hidden="true" className="text-brand [&_svg]:size-12">
        {icon}
      </EmptyMedia>
      <EmptyTitle>
        <h2>{title}</h2>
      </EmptyTitle>
      <EmptyDescription className="wrap-anywhere">
        <p>{children}</p>
      </EmptyDescription>
    </EmptyHeader>
    {action ? <EmptyContent>{action}</EmptyContent> : null}
  </Empty>
)
