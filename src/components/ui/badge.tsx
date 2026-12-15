import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "#/lib/utils"

// shadcn's base-nova Badge, restyled to docs/design/tokens.md (DN-13):
// round, 22px, the badge type, 16px icons; the soft badges follow the tint
// rule (the colour at 16% with text in that colour, never --primary); the
// outline badge's edge is --input, which holds 3:1; focus is the outline
// over a solid band, as on every control. A link badge underlines on hover
// instead of darkening: a 24% lilac tint measured 4.29:1 by day.
const badgeVariants = cva(
  [
    "group/badge inline-flex h-5.5 w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-full border border-transparent px-2 text-badge whitespace-nowrap underline-offset-2 [a]:hover:underline",
    "has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
    "outline-none focus-visible:outline-solid focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring focus-visible:ring-2 focus-visible:ring-ring-offset",
    "aria-invalid:border-destructive aria-invalid:not-focus-visible:ring-destructive/20 dark:aria-invalid:not-focus-visible:ring-destructive/40",
    "[&>svg]:pointer-events-none [&>svg]:size-4!",
  ],
  {
    variants: {
      variant: {
        default: "bg-brand/16 text-brand",
        secondary: "bg-secondary text-secondary-foreground",
        destructive: "bg-destructive/16 text-destructive",
        outline: "border-input text-foreground",
        ghost: "hover:bg-accent hover:text-foreground",
        link: "text-brand underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
