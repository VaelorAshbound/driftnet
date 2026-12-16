import type { ReactNode } from "react"
import { userEvent } from "vite-plus/test/browser"
import type { State } from "./harness.ts"

/** What form controls sit on: glass over the wallpaper, solid glass, the page. */
export const SURFACES = ["glass", "bg-glass-solid", "bg-background"] as const
export type Surface = (typeof SURFACES)[number]

/** `child` on a surface, with room around it; glass is a card. */
export function onSurface(surface: Surface, child: ReactNode) {
  if (surface !== "glass")
    return <div className={`p-4 ${surface}`}>{child}</div>
  return (
    <div className="p-4">
      <div className="glass rounded-xl p-4">{child}</div>
    </div>
  )
}

function blur() {
  if (document.activeElement instanceof HTMLElement)
    document.activeElement.blur()
}

/** At rest, then focused from the keyboard: the page's first control. */
export function states(): State[] {
  return [
    { name: "rest" },
    {
      name: "focus",
      enter: async () => {
        blur()
        await userEvent.tab()
      },
      leave: blur,
    },
  ]
}
