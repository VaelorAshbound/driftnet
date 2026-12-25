import { Suspense, useEffect, useState } from "react"
import { flushSync } from "react-dom"
import {
  type AnyRouter,
  CatchBoundary,
  type RouteComponent,
  useLocation,
  useRouter,
} from "@tanstack/react-router"
import { whenIdle } from "#/lib/when-idle"
import { BesideContext } from "./screen"
import { type Hands, swipeTabs, type Tab, tabsBeside } from "./swipe"

/** What a swipe does with the app. */
export function hands(
  router: Pick<AnyRouter, "navigate" | "preloadRoute" | "routesByPath">,
  setTab: (tab?: Tab) => void
): Hands {
  let wanted: Tab | undefined
  const screenOf = ({ to }: Tab): RouteComponent | undefined =>
    router.routesByPath[to]?.options.component
  return {
    fetch: (tab) => void screenOf(tab)?.preload?.(),
    show(tab) {
      wanted = tab
      if (!tab) return setTab()
      const screen = screenOf(tab)
      // Only once its code is here (it then has no `preload` any more). Drawn
      // before that, React would keep it back for 0.3 seconds, and the router
      // loads the whole app anew when the code can't be had.
      const put = () => {
        // Now, not with React's next render: swipe.ts opens its space next,
        // and a frame could come in between, with nothing in it.
        if (wanted === tab && !screen?.preload) flushSync(() => setTab(tab))
      }
      if (screen?.preload) {
        // Now as well: the tab on the other side may still be in there.
        flushSync(() => setTab())
        void screen.preload()?.then(put)
      } else put()
      // Its data too, once it has some, before the finger lifts.
      void router.preloadRoute({ to: tab.to })
    },
    open: ({ to }) => router.navigate({ to, state: { tab: true } }),
  }
}

/** Gets the code of the two tabs beside this one once the page is at rest:
 *  the first swipe can be faster than their code (DN-50). */
function useTabsBeside({ fetch }: Pick<Hands, "fetch">) {
  const path = useLocation({ select: ({ pathname }) => pathname })
  useEffect(
    () => whenIdle(() => tabsBeside(path).forEach(fetch)),
    [path, fetch]
  )
}

/**
 * The tab beside the one you're on, while a finger swipes to it (swipe.ts):
 * its own screen, in a window of its own over the wallpaper, at its top,
 * where a tab opens. Only to look at. It is swipe.ts that shows and hides it.
 */
export function TabSwipe() {
  const router = useRouter()
  const [tab, setTab] = useState<Tab>()
  // One for good: another would let go of the pages under the finger.
  const [own] = useState(() => hands(router, setTab))
  const [swipe] = useState(
    () => (layer: HTMLElement | null) => swipeTabs(layer, own)
  )
  useTabsBeside(own)
  return (
    <div
      ref={swipe}
      data-slot="beside"
      inert
      aria-hidden="true"
      hidden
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
