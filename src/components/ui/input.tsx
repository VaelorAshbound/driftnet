import { Input as InputPrimitive } from "@base-ui/react/input"
import type * as React from "react"
import { cn } from "#/lib/utils"
import { fieldControl } from "./field-control"

// shadcn's base-nova Input, restyled to docs/design/tokens.md (DN-13 T6):
// 48px (the touch target), 16px padding, the shared field look.
function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        fieldControl,
        "h-12 px-4 py-3 file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-meta file:text-foreground",
        className
      )}
      {...props}
    />
  )
}

export { Input }
