// The Costs screen (docs/design/screens.md §4). What it does is
// costs-page.ts's.
import { useEffect, useState, useSyncExternalStore } from "react"
import { Card, CardContent } from "#/components/ui/card"
import { Field, FieldLabel } from "#/components/ui/field"
import { NativeSelect, NativeSelectOption } from "#/components/ui/native-select"
import { LoadingStatus } from "#/components/ui/skeleton"
import { cn } from "#/lib/utils"
import type { SpendSummary } from "../../contract"
import { AccountCard, Waiting } from "../devices/account-card"
import { DidNotLoad } from "../did-not-load"
import { focusField } from "../form"
import { CapCard } from "./cap-card"
import {
  type CostsPage,
  costsPage,
  type CostsState,
  MONTH,
  TRY_AGAIN,
} from "./costs-page"
import { each, money, monthName, SERVICES, taskName } from "./words"

export default function CostsScreen({ page: given }: { page?: CostsPage }) {
  const [page] = useState(() => given ?? costsPage())
  const state = useSyncExternalStore(page.subscribe, page.state, page.state)
  const { view, failed, focus } = state
  useEffect(() => page.watch(window), [page])
  useEffect(() => focusField(focus, document), [focus])
  return (
    <>
      <LoadingStatus>
        {view ? "Costs loaded." : failed ? "" : "Loading costs"}
      </LoadingStatus>
      {failed ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-4">
            <DidNotLoad
              what="Costs"
              id={TRY_AGAIN}
              onAgain={page.on.tryAgain}
            />
          </CardContent>
        </Card>
      ) : null}
      {view || failed ? null : (
        <Card>
          <Waiting />
        </Card>
      )}
      {view ? (
        <>
          {view.months.length > 1 ? (
            <Card>
              <CardContent className="flex flex-col gap-2">
                <Field orientation="horizontal" className="flex-wrap">
                  <FieldLabel htmlFor={MONTH}>Month</FieldLabel>
                  <NativeSelect
                    id={MONTH}
                    value={shownMonth(state)}
                    disabled={state.busy}
                    onChange={page.on.pick}
                  >
                    {view.months.map((id) => (
                      <NativeSelectOption key={id} value={id}>
                        {monthName(id)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </Field>
                <MonthSaid picked={state.picked} />
              </CardContent>
            </Card>
          ) : null}
          <CapCard {...{ page, state, view }} />
          <ByService view={view} />
          <ByTask view={view} />
        </>
      ) : null}
    </>
  )
}

/** What was picked while it loads, and then what is shown. */
const shownMonth = ({ view, picked }: CostsState) =>
  picked?.is === "loading" ? picked.month : view?.month

/** There before its words. That it is shown you can see. */
function MonthSaid({ picked }: Pick<CostsState, "picked">) {
  const name = picked && monthName(picked.month)
  return (
    <output
      className={cn(
        "block text-meta empty:sr-only",
        picked?.is === "shown" && "sr-only"
      )}
    >
      {picked?.is === "loading" ? `Loading ${name}…` : ""}
      {picked?.is === "shown" ? `Showing ${name}.` : ""}
      {picked?.is === "failed" ? `${name} didn’t load. Try again.` : ""}
    </output>
  )
}

/** The longest bar is the most expensive one. */
function ByService({ view: { byService } }: { view: SpendSummary }) {
  const [first] = byService
  if (!first) return null
  return (
    <AccountCard
      id="costs-services"
      title="By service"
      hint="The cap stops AI only. The others are counted, never stopped."
    >
      <CardContent>
        <ul className="flex list-[''] flex-col gap-4">
          {byService.map(({ service, cents }) => (
            <li
              key={service}
              className="flex flex-wrap justify-between gap-x-3"
            >
              <span>{SERVICES[service]}</span>
              <span className="text-body-strong tabular-nums">
                {money(cents)}
              </span>
              <svg
                aria-hidden="true"
                width="100%"
                height="8"
                data-slot="bar"
                className="mt-1"
              >
                <rect
                  width={`${Math.max(2, (cents / first.cents) * 100)}%`}
                  height="8"
                  rx="4"
                  className="fill-brand"
                />
              </svg>
            </li>
          ))}
        </ul>
      </CardContent>
    </AccountCard>
  )
}

/** On a narrow phone, or with large text, all but the total goes below the
 *  task's name. */
const ONLY_WIDE = "@max-xs:hidden"

function ByTask({ view: { byTask } }: { view: SpendSummary }) {
  if (byTask.length === 0) return null
  return (
    <AccountCard
      id="costs-tasks"
      title="By AI task"
      hint="What each kind of question to the AI cost."
    >
      <CardContent className="@container">
        <table
          aria-labelledby="costs-tasks"
          className="w-full tabular-nums [&_td]:py-3 [&_td]:pl-3 [&_td]:text-right [&_td]:whitespace-nowrap [&_th]:font-normal [&_thead_th]:pb-1 [&_thead_th]:pl-3 [&_thead_th]:whitespace-nowrap [&_thead_th]:text-right [&_thead_th]:text-meta [&_thead_th]:text-muted-foreground [&_thead_th:first-child]:pl-0 [&_thead_th:first-child]:text-left"
        >
          <thead>
            <tr>
              <th scope="col">Task</th>
              <th scope="col" className={ONLY_WIDE}>
                Calls
              </th>
              <th scope="col">Total</th>
              <th scope="col" className={ONLY_WIDE}>
                Each
              </th>
            </tr>
          </thead>
          <tbody>
            {byTask.map(({ task, calls, cents }) => (
              <tr key={task} className="border-t align-baseline">
                <th scope="row" className="py-3 text-left wrap-anywhere">
                  {taskName(task)}
                  <span className="block text-meta text-muted-foreground @xs:hidden">
                    {calls} {calls === 1 ? "call" : "calls"},{" "}
                    {each(cents, calls)} each
                  </span>
                </th>
                <td className={ONLY_WIDE}>{calls}</td>
                <td>{money(cents)}</td>
                <td className={ONLY_WIDE}>{each(cents, calls)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </AccountCard>
  )
}
