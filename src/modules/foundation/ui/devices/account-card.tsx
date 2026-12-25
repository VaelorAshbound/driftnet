// The frame that each card of Sign-in and devices has (DN-19).
import type { ReactNode } from "react"
import { Card, CardContent, CardHeader } from "#/components/ui/card"
import { Skeleton } from "#/components/ui/skeleton"
import { signInFor } from "#/lib/sign-in-page"
import type { AccountState, CardName } from "./account-page"
import { OFFLINE, OFFLINE_WHY } from "./passkeys-flow"

/** Its name takes the focus when what had it is gone. */
export function AccountCard({
  id,
  title,
  hint,
  children,
}: {
  id: string
  title: string
  hint: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id}>
      <Card className="wrap-anywhere">
        <CardHeader>
          <h2 id={id} tabIndex={-1} className="text-heading outline-none">
            {title}
          </h2>
          <p className="text-meta text-muted-foreground">{hint}</p>
        </CardHeader>
        {children}
      </Card>
    </section>
  )
}

/** What came of it. There before its words, or a screen reader misses them.
 *  `again`: only a new sign-in helps. */
export const Outcome = ({
  id,
  text,
  again = false,
}: {
  id?: string
  text?: string | undefined
  again?: boolean | undefined
}) => (
  <>
    <output id={id} className="block text-body empty:sr-only">
      {text}
    </output>
    {again ? (
      <a
        href={signInFor("/more/devices")}
        className="text-body-strong text-brand underline underline-offset-4"
      >
        Sign in again
      </a>
    ) : null}
  </>
)

/** What came of the last thing asked in this card, or why nothing can be. */
export function WhatCame({
  card,
  state: { said, offline, form },
}: {
  card: CardName
  state: AccountState
}) {
  const mine = said?.card === card ? said : null
  return (
    <>
      <Outcome text={mine?.text} again={mine?.again} />
      {/* On the first card, and where you are typing: once is enough. The
          passkeys' card says it aloud. */}
      {offline && (card === "devices" || card === form) ? (
        <p id={card === "devices" ? OFFLINE_WHY : undefined}>{OFFLINE}</p>
      ) : null}
    </>
  )
}

/** Where its words will be. */
export const Waiting = () => (
  <CardContent className="flex flex-col gap-2">
    <Skeleton className="h-4 w-48" />
    <Skeleton className="h-3 w-28" />
  </CardContent>
)
