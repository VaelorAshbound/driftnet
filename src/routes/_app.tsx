import { createFileRoute, Outlet } from "@tanstack/react-router"
import { useEffect } from "react"
import { Frame } from "#/components/shell/frame"
import { watchSession } from "#/modules/foundation/ui/session-watch"

// The layout of every screen inside the app's frame (DN-14). It adds
// nothing to the address, and has no title of its own: it would win over
// "Page not found". Only who is signed in gets here (src/server/entry.ts).
export const Route = createFileRoute("/_app")({ component: AppFrame })

function AppFrame() {
  // Signed out from another device: this one leaves for the sign-in page.
  useEffect(() => watchSession(window), [])
  return (
    <Frame>
      <Outlet />
    </Frame>
  )
}
