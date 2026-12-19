import type * as React from "react"
import { cn } from "#/lib/utils"

// Ours, not shadcn's (ADR 0003, DN-13 T7): shadcn's Progress is Base UI's,
// which writes the bar's width and a hidden helper as style attributes in
// server HTML, and the CSP blocks them. The native <progress> draws its
// fill from its value attribute: no style, no script, read as a progress
// bar. Name it with aria-labelledby or aria-label (Chrome ignores a
// <label for> on it); give money as aria-valuetext
// ("$23.40 of $60"), or it is read as a percentage. tokens.md: a --brand
// fill (every state fill) on a --muted track, round. The fill does not
// animate (reduced motion: nothing moves). Under forced colours the
// browser draws it again, in system colours: our fills would be painted
// over as Canvas. Unknown progress is the Spinner, not this.
function Progress({ className, ...props }: React.ComponentProps<"progress">) {
  return (
    <progress
      data-slot="progress"
      className={cn(
        "block h-1 w-full appearance-none overflow-hidden rounded-full border-0 bg-muted",
        "[&::-webkit-progress-bar]:bg-transparent",
        "[&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-brand",
        "[&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-brand",
        "forced-colors:appearance-auto",
        className
      )}
      {...props}
    />
  )
}

export { Progress }
