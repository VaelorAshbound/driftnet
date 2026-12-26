// Over the list: the search, the sources, and the five views.
import {
  CheckCircleIcon,
  FunnelSimpleIcon,
  MagnifyingGlassIcon,
  XIcon,
} from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { useEffect, useRef, useState } from "react"
import { type Click, withKey } from "#/components/shell/click"
import { round, TopRow as ShellRow } from "#/components/shell/top-bar"
import { focusRing } from "#/components/ui/control-states"
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "#/components/ui/drawer"
import { cn } from "#/lib/utils"
import type { AddLead } from "../add/add-lead"
import { AddRound } from "../add/add-sheet"
import { type LeadsPage, type LeadsState, SEARCH } from "./leads-page"
import { addressOf, sourceNameOf, VIEWS } from "./words"

/** What is typed before this code is here: React would take it away. It
 *  drew `defaultValue`. */
export const typedBefore = (
  page: LeadsPage,
  field: Pick<HTMLInputElement, "value" | "defaultValue">
) => {
  if (field.value !== field.defaultValue) void page.search(field.value)
}

export function TopRow({
  page,
  state,
  sheet,
}: {
  page: LeadsPage
  state: LeadsState
  sheet: Pick<AddLead, "open">
}) {
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (field.current) typedBefore(page, field.current)
  }, [page])
  return (
    <ShellRow>
      <search className="glass flex min-h-12 min-w-0 flex-1 items-center rounded-3xl pl-4 has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-2 has-[input:focus-visible]:outline-ring has-[input:focus-visible]:outline-solid">
        <MagnifyingGlassIcon aria-hidden="true" className="size-5 shrink-0" />
        <input
          ref={field}
          id={SEARCH}
          type="search"
          enterKeyHint="search"
          autoComplete="off"
          maxLength={100}
          aria-label="Search by name or website"
          placeholder="Search leads"
          value={state.typed}
          onChange={page.on.typed}
          className="h-12 min-w-0 flex-1 bg-transparent px-3 py-2.5 text-body outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
        {state.typed ? (
          <button
            type="button"
            aria-label="Clear the search"
            className={round}
            onClick={page.on.clearSearch}
          >
            <XIcon aria-hidden="true" />
          </button>
        ) : null}
      </search>
      <SourceFilter state={state} />
      <AddRound sheet={sheet} offline={state.offline} />
    </ShellRow>
  )
}

function SourceFilter({ state }: { state: LeadsState }) {
  const [isOpen, setOpen] = useState(false)
  const { sourceId, view, words, overview } = state
  const every = { sourceId: "", name: "Every source" }
  return (
    <Drawer open={isOpen} onOpenChange={setOpen} showSwipeHandle>
      <DrawerTrigger
        aria-label={
          sourceId ? `Filter: ${sourceNameOf(state)}` : "Filter by source"
        }
        className={cn(
          "glass",
          round,
          sourceId && "bg-brand text-brand-foreground"
        )}
      >
        <FunnelSimpleIcon aria-hidden="true" />
      </DrawerTrigger>
      <DrawerContent className="mx-auto max-w-120">
        <DrawerHeader>
          <DrawerTitle>Where they were found</DrawerTitle>
          <DrawerDescription className="sr-only">
            Choose one source, or all of them.
          </DrawerDescription>
        </DrawerHeader>
        <ul className="p-2 pb-3">
          {[every, ...(overview?.sources ?? [])].map((source) => {
            const isOn = source.sourceId === sourceId
            return (
              <li key={source.sourceId}>
                <Link
                  to="/leads"
                  search={addressOf({ view, sourceId: source.sourceId })}
                  state={{ words }}
                  resetScroll={false}
                  activeOptions={{ exact: true }}
                  replace={isOn}
                  aria-current={isOn ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={cn(
                    focusRing,
                    "flex min-h-12 items-center justify-between gap-3 rounded-lg px-3 transition-colors hover:bg-accent aria-[current=page]:text-body-strong"
                  )}
                >
                  {source.name}
                  {isOn ? (
                    <CheckCircleIcon
                      aria-hidden="true"
                      className="size-6 shrink-0"
                    />
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      </DrawerContent>
    </Drawer>
  )
}

/** You are there already: only a search through every view ends. In a new
 *  tab it is a link as any other. */
export function stayHere(click: Click, page: LeadsPage) {
  if (withKey(click)) return
  click.preventDefault()
  page.on.onlyHere()
}

/** All five at once, each with its count over its name: nothing to scroll
 *  sideways (that changes the tab), and no count can move a neighbour. */
export function Views({ page, state }: { page: LeadsPage; state: LeadsState }) {
  const { overview, sourceId, words } = state
  return (
    <nav aria-label="Views" data-slot="lead-views">
      <ul className="glass grid list-[''] grid-cols-[repeat(auto-fit,minmax(3.375rem,1fr))] gap-0.5 rounded-xl bg-glass-solid p-1 backdrop-filter-none">
        {VIEWS.map(({ view, name }) => (
          <li key={view}>
            <Link
              to="/leads"
              search={addressOf({ view, sourceId })}
              state={{ words }}
              resetScroll={false}
              // Without it, New is in every other view's address as well.
              activeOptions={{ exact: true }}
              // And for an address that says something else, which is New.
              aria-current={state.view === view ? "page" : undefined}
              onClick={(event) => {
                if (state.view === view) stayHere(event, page)
              }}
              className={cn(
                focusRing,
                "flex min-h-13 flex-col items-center justify-center gap-1 rounded-lg transition-[scale,color,background-color] ease-[var(--ease-out),ease,ease] hover:bg-accent motion-safe:active:scale-97",
                "aria-[current=page]:bg-brand aria-[current=page]:text-brand-foreground",
                "forced-colors:aria-[current=page]:bg-[SelectedItem] forced-colors:aria-[current=page]:text-[SelectedItemText]"
              )}
            >
              <span className="text-heading leading-none">
                {overview?.counts[view] ?? "–"}
              </span>
              <span className="text-badge">{name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
