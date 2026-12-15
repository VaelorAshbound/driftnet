import type * as React from "react"
import { cn } from "#/lib/utils"

// shadcn's base-nova Label in the body-strong type (DN-13 T6; nova's is
// 14px medium). `htmlFor` is named, not spread, so the linter sees the
// label names a control.
function Label({
  className,
  htmlFor,
  ...props
}: React.ComponentProps<"label">) {
  return (
    <label
      htmlFor={htmlFor}
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-body-strong select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        className
      )}
      {...props}
    />
  )
}

export { Label }
