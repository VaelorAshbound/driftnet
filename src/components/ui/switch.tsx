import type * as React from "react"
import { cn } from "#/lib/utils"

// DN-13 T6, ours (the plan's decision): the native checkbox with the
// `switch` attribute and the switch role, not shadcn's Base UI Switch, whose
// hidden input carries a style attribute that the CSP blocks in server HTML.
// Safari draws `switch` as a switch and Chrome as a checkbox, so the look is
// ours (appearance: none): a 52 × 32 round track, the chosen side --brand
// (tokens.md, States use --brand), the unchosen track --muted with an
// --input edge (3:1), a 24px thumb in ::before (nova's --background measured
// 1.1:1 on the unchosen track by day, so it is --muted-foreground there)
// that moves on --duration-move and --ease-drawer (still under reduced
// motion), and a 44px tap area in ::after (its inset counts from inside the
// border). The invalid edge is full --destructive in both themes: nova's
// half strength measured 1.5:1 at night. Forced colours drop backgrounds, so
// the thumb and the chosen side name system colours.
const native = { switch: "" }

function Switch({
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <input
      type="checkbox"
      role="switch"
      {...native}
      data-slot="switch"
      className={cn(
        "peer relative inline-block h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full border border-input bg-muted outline-none",
        "transition-[background-color,border-color] duration-(--duration-move) ease-[ease]",
        "checked:border-brand checked:bg-brand",
        "before:absolute before:top-1/2 before:left-[3px] before:size-6 before:-translate-y-1/2 before:rounded-full before:bg-muted-foreground before:content-['']",
        "before:transition-[translate] before:duration-(--duration-move) before:ease-(--ease-drawer) motion-reduce:before:duration-0",
        "checked:before:translate-x-5 checked:before:bg-brand-foreground",
        "after:absolute after:-inset-[7px] after:content-['']",
        "focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring-offset",
        "disabled:cursor-not-allowed disabled:opacity-50",
        "aria-invalid:border-destructive aria-invalid:not-focus-visible:ring-3 aria-invalid:not-focus-visible:ring-destructive/20 dark:aria-invalid:not-focus-visible:ring-destructive/40",
        "contrast-more:border-2 contrast-more:border-foreground contrast-more:before:left-[2px] contrast-more:after:-inset-2 contrast-more:aria-invalid:border-destructive",
        "forced-colors:before:bg-[ButtonText] forced-colors:checked:bg-[SelectedItem] forced-colors:checked:before:bg-[SelectedItemText]",
        className
      )}
      {...props}
    />
  )
}

export { Switch }
