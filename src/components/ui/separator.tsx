import { Separator as SeparatorPrimitive } from "@base-ui/react/separator"
import { cn } from "#/lib/utils"

// shadcn's base-nova Separator (DN-13 T7): a --border hairline. Base UI
// 1.9 marks the orientation as data-orientation="horizontal"; shadcn's
// data-horizontal: classes never matched, so the line was 0px tall.

function Separator({
  className,
  orientation = "horizontal",
  ...props
}: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        "shrink-0 bg-border data-[orientation=horizontal]:h-px data-[orientation=horizontal]:w-full data-[orientation=vertical]:w-px data-[orientation=vertical]:self-stretch",
        className
      )}
      {...props}
    />
  )
}

export { Separator }
