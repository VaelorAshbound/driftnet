import { createContext, use, type ReactNode } from "react"
import { Card } from "#/components/ui/card"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty"
import { cn } from "#/lib/utils"
import { OfflineBar } from "./offline-bar"
import { MORE } from "./places"
import { slideScreen } from "./slide"
import { TopBar, sides, type Up } from "./top-bar"

type ScreenProps = { name: string; children: ReactNode }

/** The page title of a screen, for its route's head(). */
export const screenTitle = (name: string) => ({
  meta: [{ title: `${name} · Driftnet` }],
})

/** Whether this is the tab beside the one you're on, while a finger swipes
 *  to it (tab-swipe.tsx): a second page, so without the ids of the first. */
export const BesideContext = createContext(false)

/**
 * The screen's column: 560px at most, 16px in from the sides, clear of the
 * top row (tokens.md, Space and Layout) and of the phone's safe areas. It
 * ends with room for the tab bar and a toast above it, so the last control
 * can scroll clear of both. It is as tall as the window, so a lone card can
 * sit in the middle (EmptyScreen). From 1024px it is the main column of the
 * Columns layout: 600px, right of the menu (app.css, --main-x). The h1
 * inside names it. The box around it is as wide as the window, for the
 * slide (slide.ts): what waits beside the window can't be scrolled to.
 */
function Main({ children }: { children: ReactNode }) {
  const beside = use(BesideContext)
  return (
    <div ref={beside ? undefined : slideScreen} className="overflow-x-clip">
      <main
        id={beside ? undefined : "main"}
        tabIndex={-1}
        aria-labelledby="screen-name"
        className={cn(
          sides,
          "relative mx-auto flex min-h-dvh w-full max-w-140 flex-col gap-3 pt-(--screen-top) pb-(--toast-room) lg:ml-(--main-x) lg:max-w-150"
        )}
      >
        {children}
      </main>
    </div>
  )
}

/** A screen whose h1 is hidden: a tab (the tab bar names it) or the 404.
 *  `top` is its top row, when it has one (top-bar.tsx). */
export function TabScreen({
  name,
  top,
  children,
}: ScreenProps & { top?: ReactNode }) {
  const beside = use(BesideContext)
  return (
    <Main>
      {top}
      <h1 id={beside ? undefined : "screen-name"} className="sr-only">
        {name}
      </h1>
      <OfflineBar />
      {children}
    </Main>
  )
}

/** More, and the pages under it: the top bar shows their name and leads one
 *  level up, to More unless the page says otherwise. `action` is a button
 *  at its right end. `saysOffline`: the page has words of its own for that. */
export function PageScreen({
  name,
  up = MORE,
  action,
  saysOffline,
  children,
}: ScreenProps & { up?: Up; action?: ReactNode; saysOffline?: boolean }) {
  return (
    <Main>
      <TopBar name={name} up={up} action={action} />
      <OfflineBar isSaid={saysOffline} />
      {children}
    </Main>
  )
}

/**
 * A card that is the whole screen, under an icon, large and bare: an empty
 * screen says what will appear and when, in one sentence, with no button;
 * a page that isn't there has one way on (`action`). One that failed says so
 * at once to a screen reader (`alert`), with small type under it (`note`).
 */
export function EmptyScreen({
  icon,
  title,
  children,
  action,
  note,
  alert,
}: {
  icon: ReactNode
  title: string
  children: ReactNode
  action?: ReactNode
  note?: ReactNode
  alert?: boolean
}) {
  return (
    // In the middle between the top row and the tab bar (from 1024px, of
    // the window). A toast's room below it isn't part of that (app.css,
    // --screen-bottom), so as much is free above it; a card that would be
    // under the toast uses it up.
    <div className="flex flex-1 flex-col justify-center before:max-h-[calc(var(--toast-room)-var(--screen-bottom))] before:flex-1 before:content-['']">
      <Card>
        <Empty>
          {/* A new element when it becomes one: only that is said. */}
          <EmptyHeader
            key={alert ? "alert" : "quiet"}
            role={alert ? "alert" : undefined}
          >
            <EmptyMedia
              aria-hidden="true"
              className="text-brand [&_svg]:size-12"
            >
              {icon}
            </EmptyMedia>
            <EmptyTitle className="max-w-full wrap-anywhere">
              <h2>{title}</h2>
            </EmptyTitle>
            <EmptyDescription className="max-w-full wrap-anywhere">
              <p>{children}</p>
            </EmptyDescription>
          </EmptyHeader>
          {action ? (
            <EmptyContent>
              {action}
              {note}
            </EmptyContent>
          ) : null}
        </Empty>
      </Card>
    </div>
  )
}
