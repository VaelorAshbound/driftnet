import { ArrowLeftIcon } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"

/** The pages outside the app: one glass card on the wallpaper. */
export function SignedOutFrame({
  back,
  after,
  children,
}: {
  /** To the step before. Without one, the app's name is there. */
  back?: (() => void) | undefined
  /** Over the page, outside the card. */
  after?: ReactNode
  children: ReactNode
}) {
  return (
    <main
      aria-labelledby="sign-in-title"
      // From the top, not the middle: a longer step or an error grows the card
      // downwards, and nothing above it moves. A short window has no room to
      // spare for that.
      className="flex justify-center [@media(min-height:40rem)]:pt-[16dvh]"
    >
      <Card className="w-full max-w-[400px] sm:[--card-spacing:--spacing(6)]">
        <CardContent className="flex flex-col gap-5">
          <div className="flex min-h-11 items-center">
            {back ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="-ml-3"
                onClick={back}
              >
                <ArrowLeftIcon aria-hidden="true" data-icon="inline-start" />
                Back
              </Button>
            ) : (
              <p className="flex items-center gap-2.5 text-body-strong">
                <img src="/favicon.svg" alt="" width="36" height="36" />
                Driftnet
              </p>
            )}
          </div>
          {children}
        </CardContent>
      </Card>
      {after}
    </main>
  )
}
