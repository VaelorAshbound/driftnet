import * as React from "react"
import { sayLoading } from "#/lib/loading-says"
import { cn } from "#/lib/utils"

// shadcn's base-nova Skeleton, restyled to docs/design/tokens.md (DN-13 T7):
// a --muted shape, round by default (lines; number blocks pass rounded-sm),
// pulsing as shadcn's animate-pulse (2s, the tokens' curve). Opacity only,
// so it stays under reduced motion: nothing moves. Decoration: hidden from
// screen readers, who hear LoadingStatus instead.
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      aria-hidden="true"
      className={cn("animate-pulse rounded-full bg-muted", className)}
      {...props}
    />
  )
}

// Ours (audit finding A9): an aria-busy region never says that its content
// arrived. Render this from the first paint, keep it mounted, and change
// its words when the content is in ("Loading leads" → "Leads loaded."): a
// screen reader reads the change, politely. Unmounting it, or mounting it
// with the final words, says nothing. Its first words come with it, so the
// shell says those, when they begin with "Loading" (loading-says.ts): only in
// a build, as React's StrictMode in `vp dev` ends the first effect at once.
// Put it beside the aria-busy region, not inside: some screen readers hold
// back what changes inside a busy one.
// An <output> is a status (polite) without a role attribute.
function LoadingStatus({
  className,
  children = "",
  ...props
}: React.ComponentProps<"output"> & { children?: string }) {
  const came = React.useRef(true)
  React.useEffect(() => sayLoading(children, came), [children])
  return (
    <output
      data-slot="loading-status"
      className={cn("sr-only", className)}
      {...props}
    >
      {children}
    </output>
  )
}

export { LoadingStatus, Skeleton }
