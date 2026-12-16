import { CaretDownIcon } from "@phosphor-icons/react"
import type * as React from "react"
import { cn } from "#/lib/utils"
import { fieldControl } from "./field-control"

// shadcn's base-nova Native Select, restyled to docs/design/tokens.md
// (DN-13 T6): the shared field look, 48px, 16px text (nova's is 14px).
// Its small size (28px) is gone: under the 44px touch target.
function NativeSelect({
  className,
  ...props
}: Omit<React.ComponentProps<"select">, "size">) {
  return (
    <div
      className={cn("group/native-select relative w-fit", className)}
      data-slot="native-select-wrapper"
    >
      <select
        data-slot="native-select"
        className={cn(fieldControl, "h-12 appearance-none pr-11 pl-4")}
        {...props}
      />
      <CaretDownIcon
        className="pointer-events-none absolute top-1/2 right-4 size-5 -translate-y-1/2 text-muted-foreground select-none forced-colors:text-[CanvasText] group-has-[select:disabled]/native-select:opacity-50"
        aria-hidden="true"
        data-slot="native-select-icon"
      />
    </div>
  )
}

function NativeSelectOption({
  className,
  ...props
}: React.ComponentProps<"option">) {
  return (
    <option
      data-slot="native-select-option"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  )
}

function NativeSelectOptGroup({
  className,
  ...props
}: React.ComponentProps<"optgroup">) {
  return (
    <optgroup
      data-slot="native-select-optgroup"
      className={cn("bg-[Canvas] text-[CanvasText]", className)}
      {...props}
    />
  )
}

export { NativeSelect, NativeSelectOptGroup, NativeSelectOption }
