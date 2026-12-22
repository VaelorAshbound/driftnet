import type * as React from "react"
import { cn } from "#/lib/utils"

// DN-13 T9, ours: one choice of a few, side by side (the theme, Auto · Day ·
// Night; checkpoint 2 found a select's open list is the browser's own).
// Native radios, not a toggle group: a choice of one is a radio group
// (named by its fieldset's legend, arrow keys move the choice), and native
// inputs need no script and write no style attribute, which the CSP blocks
// in server HTML (ADR 0003). Each radio is hidden inside its label; the
// label draws the segment. tokens.md: a round --field track with an
// --input edge (3:1), the chosen segment --brand with --brand-foreground
// (States), 44px to tap, the label type, press 0.97 (not under reduced
// motion), focus as the outline (on the label, as the radio is hidden).
// Forced colours drop fills, so the chosen segment names system colours; its
// words opt out of the box Chrome paints behind text there, which has the
// page's colour and hid them (accessibility audit, T9).
function SegmentedControl({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="segmented-control"
      className={cn(
        "grid auto-cols-fr grid-flow-col gap-1 rounded-full border border-input bg-field p-1",
        "contrast-more:border-2 contrast-more:border-foreground",
        className
      )}
      {...props}
    />
  )
}

function SegmentedControlItem({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<"input">, "type">) {
  return (
    <label
      data-slot="segmented-control-item"
      className={cn(
        "relative flex min-h-11 min-w-0 cursor-pointer items-center justify-center rounded-full px-3 py-1.5 text-center text-label leading-5 text-foreground select-none",
        "transition-[scale,color,background-color] ease-[var(--ease-out),ease,ease] has-enabled:motion-safe:active:scale-97",
        "has-checked:bg-brand has-checked:text-brand-foreground",
        "has-focus-visible:outline-solid has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring has-focus-visible:ring-2 has-focus-visible:ring-ring-offset",
        "has-disabled:cursor-not-allowed has-disabled:opacity-50",
        "forced-colors:has-checked:bg-[SelectedItem] forced-colors:has-checked:text-[SelectedItemText]",
        className
      )}
    >
      <input type="radio" className="peer sr-only" {...props} />
      <span className="forced-colors:peer-checked:forced-color-adjust-none">
        {children}
      </span>
    </label>
  )
}

export { SegmentedControl, SegmentedControlItem }
