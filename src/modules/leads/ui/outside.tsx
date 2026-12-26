import { ArrowSquareOutIcon } from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"

/** To another site: in a new tab, and its label says so. It starts with what
 *  the link shows, for who speaks to their computer. */
export const Outside = ({
  href,
  label,
  children,
}: {
  href: string
  label: string
  children: ReactNode
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    aria-label={label}
    className={cn(
      focusRing,
      "inline-flex min-h-11 max-w-full items-center gap-1 rounded-lg text-meta text-brand underline-offset-4 hover:underline"
    )}
  >
    <span className="min-w-0 wrap-anywhere">{children}</span>
    <ArrowSquareOutIcon aria-hidden="true" className="size-4 shrink-0" />
  </a>
)
