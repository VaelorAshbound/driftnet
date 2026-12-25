// The month against its cap: a meter, and the same in numbers.
import type { ReactNode } from "react"
import { WarningCircleIcon } from "@phosphor-icons/react"
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert"
import { CardContent } from "#/components/ui/card"
import { capLevel, nextStart } from "#/lib/spend-cap"
import { cn } from "#/lib/utils"
import type { SpendSummary } from "../../contract"
import { AccountCard } from "../devices/account-card"
import { CapControl } from "./cap-form"
import { CAP, type CostsPage, type CostsState, isThisMonth } from "./costs-page"
import { cap, forecast, money, monthName } from "./words"

const HEADS = {
  "no-cap": {
    title: "No monthly cap",
    hint: "AI drafts and audits are off until you set one.",
  },
  "this-month": {
    title: "This month",
    hint: "Everything counts. The cap stops AI only.",
  },
}

/** One card, whatever it says: what is said and typed at its end stays there
 *  when a first cap comes, from here or from another device. */
export function CapCard({
  page,
  state,
  view,
}: {
  page: CostsPage
  state: CostsState
  view: SpendSummary
}) {
  const isNow = isThisMonth(view)
  const head = isNow
    ? HEADS[view.capCents === 0 ? "no-cap" : "this-month"]
    : { title: monthName(view.month), hint: "Spent in all." }
  return (
    <AccountCard id={CAP} {...head}>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-4">
          <Figures view={view} />
        </div>
        {isNow ? <CapControl {...{ page, state, view }} /> : null}
      </CardContent>
    </AccountCard>
  )
}

function Figures({ view }: { view: SpendSummary }) {
  const { capCents, spentCents, heldCents, heldCalls, unknownCents } = view
  if (!isThisMonth(view))
    return (
      <>
        <p className="text-title tabular-nums">{money(spentCents)}</p>
        <Unknown cents={unknownCents}>
          what it really cost was never found out.
        </Unknown>
      </>
    )
  if (capCents === 0)
    return (
      <p>
        Without a cap the limit is $0, so nothing can spend by surprise.
        {spentCents > 0 ? ` ${money(spentCents)} is spent this month.` : ""}
      </p>
    )
  const pace = forecast(view)
  const amounts = {
    Spent: spentCents,
    Held: heldCents,
    Left: Math.max(0, capCents - spentCents - heldCents),
  }
  return (
    <>
      <p>
        <span className="text-title tabular-nums">{money(spentCents)}</span> of{" "}
        {cap(capCents)}
      </p>
      <Meter view={view} />
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-x-3">
        {Object.entries(amounts).map(([name, cents]) => (
          <div key={name}>
            <dt className="text-meta text-muted-foreground">{name}</dt>
            <dd className="text-body-strong tabular-nums">{money(cents)}</dd>
          </div>
        ))}
      </dl>
      <Level view={view} />
      {pace ? <p>{pace}</p> : null}
      {heldCalls > 0 ? (
        <p className="text-meta text-muted-foreground">
          {heldCalls === 1
            ? "Held while an AI call finishes."
            : `Held while ${heldCalls} AI calls finish.`}{" "}
          Unused money comes back.
        </p>
      ) : null}
      <Unknown cents={unknownCents}>
        it waits for OpenRouter’s numbers, checked once a day.
      </Unknown>
    </>
  )
}

const Unknown = ({ cents, children }: { cents: number; children: ReactNode }) =>
  cents > 0 ? (
    <p className="text-meta text-muted-foreground">
      {money(cents)} of the spent amount is the most it can be: {children}
    </p>
  ) : null

/** For the eye only: the numbers are right below it. */
function Meter({
  view: { capCents, spentCents, heldCents },
}: {
  view: SpendSummary
}) {
  const share = (cents: number) => Math.min(100, (cents / capCents) * 100)
  const spent = share(spentCents)
  const both = share(spentCents + heldCents)
  const isReached = capLevel(spentCents, capCents) === "reached"
  return (
    <svg
      aria-hidden="true"
      width="100%"
      height="12"
      data-slot="bar"
      className="overflow-hidden rounded-full bg-muted forced-colors:border"
    >
      {both > spent ? (
        <rect
          x={`${spent}%`}
          width={`${both - spent}%`}
          height="12"
          // A gap between the two, so that it doesn't take the colours.
          className={cn("fill-brand/50", spent > 0 && "translate-x-0.5")}
        />
      ) : null}
      <rect
        width={`${spent}%`}
        height="12"
        rx="4"
        className={isReached ? "fill-destructive" : "fill-brand"}
      />
    </svg>
  )
}

/** There from the start, so it is no news: nothing interrupts. */
function Level({ view }: { view: SpendSummary }) {
  const { capCents, spentCents, month } = view
  const level = capLevel(spentCents, capCents)
  if (level !== "near" && level !== "reached") return null
  const isReached = level === "reached"
  return (
    <Alert polite variant={isReached ? "destructive" : "default"}>
      <WarningCircleIcon aria-hidden="true" />
      <AlertTitle>
        {isReached
          ? `AI is paused until ${nextStart(month)}`
          : `${Math.floor((spentCents / capCents) * 100)}% of the cap is used`}
      </AlertTitle>
      <AlertDescription>
        {isReached
          ? "Or until you raise the cap. Everything that isn’t AI goes on."
          : `AI pauses when the next call might not fit under ${cap(capCents)}, until ${nextStart(month)}.`}
      </AlertDescription>
    </Alert>
  )
}
