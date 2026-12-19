import { cva, type VariantProps } from "class-variance-authority"
import type * as React from "react"
import { cn } from "#/lib/utils"

// shadcn's base-nova Alert, restyled to docs/design/tokens.md (DN-13 T7):
// the offline bar and the error card (screens.md, shared states). A solid
// surface (--glass-solid, so no blur to pay for and no glass in the
// budget), radius xl and 16px padding like a card, the title in the
// heading role, the description in body. The action takes its own grid
// column beside the text instead of shadcn's absolute corner, so a long
// description wraps beside it and never runs under it; the auto column
// keeps its button on one line (Space). The description's top margin,
// not a row gap, spaces it from the title, so a title alone adds nothing.
// An alert interrupts; polite makes it a status, read when the reader is
// idle. A status is heard when its words change, not always when it
// arrives with them (A9): keep a polite one mounted and change its words,
// or show it empty and fill it.
const alertVariants = cva(
  [
    "group/alert relative grid w-full items-start gap-x-3 rounded-xl border bg-glass-solid p-4 text-left text-body text-card-foreground",
    "has-[>svg]:grid-cols-[auto_1fr] has-data-[slot=alert-action]:grid-cols-[1fr_auto] has-[>svg]:has-data-[slot=alert-action]:grid-cols-[auto_1fr_auto]",
    "*:[svg]:row-span-2 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-6",
  ],
  {
    variants: {
      variant: {
        default: "",
        destructive:
          "*:data-[slot=alert-title]:text-destructive *:[svg]:text-destructive",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  polite = false,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof alertVariants> & { polite?: boolean }) {
  return (
    <div
      data-slot="alert"
      role={polite ? "status" : "alert"}
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "text-heading group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "mt-1 text-body text-pretty text-muted-foreground group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-4",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn(
        "col-start-[-2] row-span-2 row-start-1 flex items-center gap-2 self-center",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
