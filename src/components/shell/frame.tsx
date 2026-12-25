import type { ReactNode } from "react"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"
import { skipToContent } from "./focus"
import { noMenuOnHold } from "./hold"
import { LoadingSays } from "./loading-says"
import { Menu } from "./menu"
import { OfflineSays } from "./offline-bar"
import { RefreshButton } from "./refresh-button"
import { TabBar } from "./tab-bar"
import { TabSwipe } from "./tab-swipe"

/**
 * The frame every screen of the app sits in (docs/design/screens.md §1):
 * the way past the navigation first, then Refresh, the wide menu, the screen and the
 * tab bar; the window's width shows one of the two (from 1024px, the menu). A
 * screen brings its own `<main id="main">` (screen.tsx). The wallpaper runs
 * to every edge, so the page has no margin here (app.css, body).
 */
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div data-slot="frame" onContextMenu={noMenuOnHold}>
      <a
        href="#main"
        onClick={skipToContent}
        className={cn(
          focusRing,
          "fixed top-[calc(--spacing(3)+env(safe-area-inset-top))] left-[calc(--spacing(3)+env(safe-area-inset-left))] z-70 flex min-h-11 items-center rounded-full bg-glass-solid px-4 text-label text-foreground shadow-md not-focus-visible:-translate-y-[calc(100%+--spacing(16)+env(safe-area-inset-top))]"
        )}
      >
        Skip to content
      </a>
      <RefreshButton />
      <OfflineSays />
      <LoadingSays />
      <Menu />
      {children}
      <TabSwipe />
      <TabBar />
    </div>
  )
}
