import { createFileRoute, Outlet } from "@tanstack/react-router"
import { Frame } from "#/components/shell/frame"

// The layout of every screen inside the app's frame (DN-14). It adds
// nothing to the address, and has no title of its own: it would win over
// "Page not found". Only who is signed in gets here (src/server/entry.ts).
export const Route = createFileRoute("/_app")({ component: AppFrame })

function AppFrame() {
  return (
    <Frame>
      <Outlet />
    </Frame>
  )
}
