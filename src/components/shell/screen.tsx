import type { ReactNode } from "react"
import { Card } from "#/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty"

type ScreenProps = { name: string; children: ReactNode }

/** The page title of a screen, for its route's head(). */
export const screenTitle = (name: string) => ({
  meta: [{ title: `${name} · Driftnet` }],
})

/**
 * The screen's column: 560px at most, 16px in from the sides, clear of the
 * top row and the tab bar (tokens.md, Space and Layout) and of the phone's
 * safe areas. It is as tall as the window, so a lone card can sit in the
 * middle (EmptyScreen).
 */
const column =
  "mx-auto flex min-h-dvh w-full max-w-140 flex-col gap-3 pt-(--screen-top) pr-[calc(--spacing(4)+env(safe-area-inset-right))] pb-(--screen-bottom) pl-[calc(--spacing(4)+env(safe-area-inset-left))]"

/** A screen whose h1 is hidden: a tab (the tab bar names it) or the 404. */
export function TabScreen({ name, children }: ScreenProps) {
  return (
    <main
      id="main"
      tabIndex={-1}
      aria-labelledby="screen-name"
      className={column}
    >
      <h1 id="screen-name" className="sr-only">
        {name}
      </h1>
      {children}
    </main>
  )
}

/** More, and the pages under it: they show their own name, and moving to
 *  one puts focus on it (focus.ts). */
export function PageScreen({ name, children }: ScreenProps) {
  return (
    <main
      id="main"
      tabIndex={-1}
      aria-labelledby="screen-name"
      className={column}
    >
      <h1
        id="screen-name"
        data-screen-name
        tabIndex={-1}
        className="text-title wrap-anywhere"
      >
        {name}
      </h1>
      {children}
    </main>
  )
}

/**
 * A card that is the whole screen, under an icon, large and bare: an empty
 * screen says what will appear and when, in one sentence, with no button;
 * a page that isn't there has one way on (`action`).
 */
export function EmptyScreen({
  icon,
  title,
  children,
  action,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
  action?: ReactNode
}) {
  return (
    <Card className="my-auto">
      <Empty>
        <EmptyHeader>
          <EmptyMedia aria-hidden="true" className="text-brand [&_svg]:size-12">
            {icon}
          </EmptyMedia>
          <EmptyTitle className="max-w-full wrap-anywhere">
            <h2>{title}</h2>
          </EmptyTitle>
          <EmptyDescription className="max-w-full wrap-anywhere">
            <p>{children}</p>
          </EmptyDescription>
        </EmptyHeader>
        {action ? <EmptyContent>{action}</EmptyContent> : null}
      </Empty>
    </Card>
  )
}
