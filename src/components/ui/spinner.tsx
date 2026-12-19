import { SpinnerIcon } from "@phosphor-icons/react"
import type * as React from "react"
import { cn } from "#/lib/utils"

// shadcn's base-nova Spinner (DN-13 T7): a status named Loading. The
// status is an <output> (no role attribute) holding the icon, so size it
// with className (size-4 by default). Under reduced motion it fades
// (shadcn's pulse) instead of turning: tokens.md, Motion, nothing moves.
function Spinner({
  className,
  "aria-label": label = "Loading",
  ...props
}: React.ComponentProps<"output">) {
  return (
    <output
      data-slot="spinner"
      aria-label={label}
      className={cn("inline-flex size-4 shrink-0", className)}
      {...props}
    >
      <SpinnerIcon
        aria-hidden="true"
        className="size-full animate-spin motion-reduce:animate-pulse"
      />
    </output>
  )
}

export { Spinner }
