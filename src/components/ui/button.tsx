import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "#/lib/utils"
import { focusRing, invalidRing } from "./control-states"

// A label too long for its row wraps instead of running off the card. h-fit,
// as an auto height would stretch to a taller neighbour.
const wraps = "h-fit max-w-full py-1.5 text-center leading-5"

// shadcn's base-nova Button, restyled to docs/design/tokens.md (DN-13):
// round, the label type, 48px (44px small: the touch target), the 0.97
// press on our motion tokens in place of the 1px drop, and the focus
// outline over a solid band (States) in place of nova's ring, so it
// survives forced colours. Sizes under 44px are gone.
const buttonVariants = cva(
  [
    "group/button inline-flex shrink-0 items-center justify-center rounded-full border border-transparent bg-clip-padding text-label select-none",
    // The press on --ease-out, colour changes on plain ease (Motion).
    "transition-[scale,color,background-color] ease-[var(--ease-out),ease,ease] motion-safe:active:not-aria-[haspopup]:scale-97",
    "outline-none",
    focusRing,
    // Disabled three ways: natively (:disabled, its fieldset's too), by
    // Base UI (data-disabled), or loading, which keeps focus
    // (focusableWhenDisabled: aria-disabled, no native attribute). While a
    // loading button holds the keyboard's focus it is drawn whole, or its
    // focus outline and band would be half strength.
    "disabled:pointer-events-none disabled:opacity-50 data-disabled:pointer-events-none data-disabled:opacity-50 aria-disabled:focus-visible:opacity-100",
    invalidRing,
    // Every variant shows its edge under more contrast, but a link (States).
    "contrast-more:border-2 contrast-more:border-foreground",
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-5",
  ],
  {
    variants: {
      variant: {
        // The one main action: lilac with the day sheen (Colour).
        default:
          "bg-primary text-primary-foreground shadow-(--primary-sheen) hover:bg-primary/90",
        outline:
          "border-input bg-background hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground dark:bg-muted",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklab,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground",
        // The tint rule, the colour at 16% with text in that colour, mixed
        // into solid glass rather than see-through, so the label holds 4.5:1
        // on any surface: the see-through 24% hover tint on the lilac page
        // measured 4.37:1.
        destructive:
          "bg-[color-mix(in_oklab,var(--destructive)_16%,var(--glass-solid))] text-destructive hover:bg-[color-mix(in_oklab,var(--destructive)_24%,var(--glass-solid))]",
        link: "text-brand underline-offset-4 hover:underline contrast-more:border contrast-more:border-transparent contrast-more:underline",
      },
      size: {
        default: `min-h-12 gap-1.5 px-5 has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4 ${wraps}`,
        sm: `min-h-11 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3 ${wraps}`,
        icon: "size-12 [&_svg:not([class*='size-'])]:size-6",
        "icon-sm": "size-11 [&_svg:not([class*='size-'])]:size-6",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
