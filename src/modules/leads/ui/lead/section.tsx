import { CaretDownIcon } from "@phosphor-icons/react"
import { type ReactNode, useId, useState } from "react"
import { Badge } from "#/components/ui/badge"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { focusRing } from "#/components/ui/control-states"
import { Spinner } from "#/components/ui/spinner"
import { cn } from "#/lib/utils"
import type { LeadPageState } from "./lead-page"

type Listed = Pick<LeadPageState["events"], "nextCursor" | "more"> & {
  offline: boolean
}

/** The focus on one of them, where what sticks out is cut off. */
export const inside =
  "rounded-sm focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring focus-visible:outline-solid"

/** One part of a lead's page: its newest is always there, the older ones
 *  unfold under it, and the oldest come from our server when asked for. */
export function Section<T>({
  id,
  name,
  items,
  count,
  nextCursor,
  more,
  offline,
  empty,
  isOpenAtFirst,
  onMore,
  before,
  staysOpen = false,
  children,
}: Listed & {
  /** Of its heading. */
  id: string
  name: string
  items: readonly T[] | null
  /** When it is another number than what is shown. */
  count?: number | undefined
  /** What there is to say about none. */
  empty: string
  isOpenAtFirst: boolean
  onMore: () => void
  /** Over the newest one, always there. */
  before?: ReactNode
  /** The older ones can't fold now: you write in one of them. */
  staysOpen?: boolean
  children: (item: T) => ReactNode
}) {
  const [isOpen, setOpen] = useState(isOpenAtFirst)
  // For good: folded right after Save, the focus would go with it.
  if (staysOpen && !isOpen) setOpen(true)
  const rest = useId()
  const [newest, ...older] = items ?? []
  const hasOlder = older.length > 0 || (newest && nextCursor !== null)
  const ask = { name, more, offline, onMore }
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 id={id} tabIndex={-1} className={cn(focusRing, "text-heading")}>
          {hasOlder ? (
            <button
              type="button"
              aria-expanded={isOpen}
              aria-controls={rest}
              onClick={() => setOpen(!isOpen)}
              className={cn(
                focusRing,
                "-mx-2 -my-1 flex min-h-11 w-[calc(100%+--spacing(4))] items-center gap-2 rounded-lg px-2 text-left text-heading transition-colors hover:bg-accent/50"
              )}
            >
              {name}
              <Badge variant="secondary">
                {count ?? items?.length}
                {nextCursor ? "+" : ""}
              </Badge>
              <CaretDownIcon
                aria-hidden="true"
                className={cn(
                  "ml-auto size-5 transition-transform duration-(--duration-base) ease-out motion-reduce:transition-none",
                  isOpen && "rotate-180"
                )}
              />
            </button>
          ) : (
            name
          )}
        </h2>
        {before}
        {newest === undefined ? (
          <Nothing {...ask} hasMore={nextCursor !== null} empty={empty} />
        ) : (
          children(newest)
        )}
        {hasOlder ? (
          <div
            id={rest}
            inert={!isOpen}
            className={cn(
              "-mt-3 grid transition-[grid-template-rows,opacity] duration-(--duration-base) ease-out motion-reduce:transition-[opacity]",
              isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr] opacity-0"
            )}
          >
            <div className="min-h-0 overflow-hidden">
              <div className="flex flex-col gap-3 pt-3 *:border-t *:pt-3">
                {older.map(children)}
                {nextCursor ? (
                  <Older {...ask} isAgain={more === "failed"} />
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  )
}

type MoreProps = Pick<Listed, "more" | "offline"> & {
  name: string
  onMore: () => void
}

/** None, or they didn't come with the rest. */
const Nothing = ({
  empty,
  hasMore,
  ...ask
}: MoreProps & { empty: string; hasMore: boolean }) =>
  ask.more === "idle" && !hasMore ? (
    <p className="text-muted-foreground">{empty}</p>
  ) : (
    <Older {...ask} isAgain={!hasMore} />
  )

function Older({
  name,
  more,
  offline,
  onMore,
  isAgain,
}: MoreProps & { isAgain: boolean }) {
  const isBusy = more === "busy"
  if (offline)
    return (
      <p className="text-center text-meta text-muted-foreground">
        {isAgain ? "This needs a connection." : "Older ones need a connection."}
      </p>
    )
  return (
    <div className="flex flex-col items-center gap-1">
      {more === "failed" ? (
        <p role="alert" className="text-meta text-destructive">
          That didn’t load.
        </p>
      ) : null}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled={isBusy}
        focusableWhenDisabled
        onClick={onMore}
      >
        {isBusy ? <Spinner aria-label="Loading" /> : null}
        {isAgain ? "Try again" : "Show older"}
        <span className="sr-only"> in {name}</span>
      </Button>
    </div>
  )
}
