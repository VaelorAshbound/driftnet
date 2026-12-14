// shadcn/ui's Badge, Empty and Skeleton (base flavour), the same names and
// slots without Tailwind: stage.css styles them (.s-badge-*, .s-empty*,
// .s-skel) and each step 10 look restyles them (.parts-a to -d). DN-13
// swaps in `shadcn add badge empty skeleton`.
import type { ComponentProps } from "react"

export type BadgeVariant = "default" | "secondary" | "outline" | "destructive"

export function Badge({
  variant = "default",
  className,
  ...props
}: Omit<ComponentProps<"span">, "className"> & {
  variant?: BadgeVariant
  className?: string
}) {
  return (
    <span
      data-slot="badge"
      data-variant={variant}
      className={`s-tag${className ? ` ${className}` : ""}`}
      {...props}
    />
  )
}

export function Empty({
  size = "page",
  className,
  ...props
}: Omit<ComponentProps<"div">, "className"> & {
  size?: "page" | "inline"
  className?: string
}) {
  return (
    <div
      data-slot="empty"
      data-size={size}
      className={`s-empty${className ? ` ${className}` : ""}`}
      {...props}
    />
  )
}
export function EmptyHeader(props: ComponentProps<"div">) {
  return <div data-slot="empty-header" className="s-empty-header" {...props} />
}
export function EmptyMedia(props: ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-icon"
      data-variant="icon"
      className="s-empty-media"
      aria-hidden="true"
      {...props}
    />
  )
}
export function EmptyTitle({ children, ...props }: ComponentProps<"h2">) {
  return (
    <h2 data-slot="empty-title" className="s-empty-title" {...props}>
      {children}
    </h2>
  )
}
export function EmptyDescription(props: ComponentProps<"p">) {
  return <p data-slot="empty-description" className="s-empty-desc" {...props} />
}
export function EmptyContent(props: ComponentProps<"div">) {
  return (
    <div data-slot="empty-content" className="s-empty-content" {...props} />
  )
}

/** A placeholder bar. `w` is a width class (s-w-30 … s-w-100). */
export function Skeleton({
  shape = "line",
  w = "s-w-100",
}: {
  shape?: "line" | "title" | "pill" | "round" | "button" | "hero"
  w?: string
}) {
  return (
    <div
      data-slot="skeleton"
      data-shape={shape}
      className={`s-skel ${w}`}
      aria-hidden="true"
    />
  )
}
