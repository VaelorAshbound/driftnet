import type * as React from "react"
import { cn } from "#/lib/utils"
import { fieldControl } from "./field-control"

// shadcn's base-nova Textarea, restyled to docs/design/tokens.md (DN-13
// T6): it grows with its text from 96px, the shared field look.
function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        fieldControl,
        "flex field-sizing-content min-h-24 px-4 py-3",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
