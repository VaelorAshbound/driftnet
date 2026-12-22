import type { ReactNode } from "react"
import { TabBar } from "./tab-bar"

/**
 * The frame every screen of the app sits in (docs/design/screens.md §1):
 * the way past the navigation first, then the screen, then the tab bar. A
 * screen brings its own `<main id="main">` (screen.tsx). The wallpaper runs
 * to every edge, so the page has no margin here (app.css, body).
 */
export function Frame({ children }: { children: ReactNode }) {
  return (
    <div data-slot="frame">
      <a
        href="#main"
        className="fixed top-[calc(--spacing(3)+env(safe-area-inset-top))] left-[calc(--spacing(3)+env(safe-area-inset-left))] z-70 flex min-h-11 items-center rounded-full bg-glass-solid px-4 text-label text-foreground shadow-md outline-none not-focus-visible:-translate-y-[calc(100%+--spacing(16))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        Skip to content
      </a>
      {children}
      <TabBar />
    </div>
  )
}
