import { Suspense, useState } from "react"
import {
  type AnyRouter,
  CatchBoundary,
  useRouter,
} from "@tanstack/react-router"
import { BesideContext } from "./screen"
import { type Hands, swipeTabs, type Tab } from "./swipe"

/** What a swipe does with the app. */
export const hands = (
  router: Pick<AnyRouter, "navigate" | "preloadRoute">,
  setTab: (tab?: Tab) => void
): Hands => ({
  show(tab) {
    setTab(tab)
    // Its code, and its data once it has some, before the finger lifts.
    if (tab) void router.preloadRoute({ to: tab.to })
  },
  open: ({ to }) => router.navigate({ to, state: { tab: true } }),
})

/**
 * The tab beside the one you're on, while a finger swipes to it (swipe.ts):
 * its own screen, in a window of its own over the wallpaper, at its top,
 * where a tab opens. Only to look at.
 */
export function TabSwipe() {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>()
  // One for good: another would let go of the pages under the finger.
  const [swipe] = useState(
    () => (layer: HTMLElement | null) => swipeTabs(layer, hands(router, setTab))
  )
  return (
    <div
      ref={swipe}
      data-slot="beside"
      inert
      aria-hidden="true"
      hidden={!tab}
      className="pointer-events-none fixed inset-0 z-5 overflow-hidden will-change-[translate] lg:hidden"
    >
      {tab ? <TabBeside tab={tab} /> : null}
    </div>
  )
}

/** A tab's screen drawn outside its route, so it reads its data from the
 *  query cache, not with `Route.useLoaderData()` (docs/adr/0005). One that
 *  fails here shows nothing, and its error once it is open. */
export function TabBeside({ tab }: { tab: Tab }) {
  const Screen = useRouter().routesByPath[tab.to].options.component
  return (
    <BesideContext value={true}>
      <CatchBoundary getResetKey={() => tab.to} errorComponent={() => null}>
        <Suspense>{Screen ? <Screen /> : null}</Suspense>
      </CatchBoundary>
    </BesideContext>
  )
}
