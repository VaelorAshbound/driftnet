import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import {
  CheckCircleIcon,
  InfoIcon,
  SpinnerIcon,
  WarningIcon,
  XCircleIcon,
  XIcon,
} from "@phosphor-icons/react"
import * as React from "react"
import { cn } from "#/lib/utils"
import { Button } from "./button"
import { focusRing } from "./control-states"

// shadcn's base-nova Toast, restyled to docs/design/tokens.md (DN-13 T8):
// "Offer removed. Undo" and the like. Glass with shadow-lg, radius xl,
// above everything (z 60). It arrives from below in --duration-slow on
// --ease-out and leaves in --duration-base; under reduced motion it only
// fades where it is: no slide, no height animation (the prototype kept
// one; we don't), and a swipe still follows the finger. It keeps clear of
// the phone's gesture bar and notch (safe areas). Base UI's viewport is a polite
// live region named Notifications, there before any toast. Base UI hides
// the close button from screen readers until the stack expands; ours is
// always visible, so it is always in the accessibility tree too.
//
// The accessibility audit of /dev/kit (T9) added three rules. A toast with
// an action stays until it is closed: 5 seconds is too short to find Undo
// with a screen reader. When the last toast closes with focus inside, focus
// goes back to where it came from (Base UI 1.9 does that only after F6).
// And a toast never covers the control that has focus: pages leave
// --toast-room at their end (app.css).

/** Base UI's manager, but a toast with an action has no timer. */
function createToastManager<Data extends object = object>() {
  const manager = ToastPrimitive.createToastManager<Data>()
  return {
    ...manager,
    add: <T extends Data = Data>(
      options: Parameters<typeof manager.add<T>>[0]
    ) =>
      manager.add<T>(
        options.actionProps ? { timeout: 0, ...options } : options
      ),
  }
}

const toast = createToastManager()

function ToastProvider({ ...props }: ToastPrimitive.Provider.Props) {
  return <ToastPrimitive.Provider {...props} />
}

function ToastPortal({ ...props }: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot="toast-portal" {...props} />
}

const FRONT_TOAST = "[data-slot=toast]:not([data-ending-style],[data-limited])"

/**
 * Where focus was before it entered the toasts, and back there when the last
 * one closes. An action that moves focus itself (to a restored row) wins.
 */
function useFocusReturn(viewport: React.RefObject<HTMLDivElement | null>) {
  const { toasts } = ToastPrimitive.useToastManager()
  const cameFrom = React.useRef<Element | null>(null)
  const open = toasts.some((item) => item.transitionStatus !== "ending")

  React.useEffect(() => {
    if (open) return
    const focused = document.activeElement
    const back = cameFrom.current
    cameFrom.current = null
    if (!viewport.current?.contains(focused)) return
    if (!(back instanceof HTMLElement)) return
    // Only the keyboard's user is scrolled there; a tap stays where it is.
    back.focus({ preventScroll: !focused?.matches(":focus-visible") })
  }, [open, viewport])

  // F6 goes to the front toast. Base UI's own F6 keeps the place it came
  // from for good, and Tab jumps back there from every later toast, so this
  // runs first (capture) and stops it.
  React.useEffect(() => {
    if (!open) return
    const onF6 = (event: KeyboardEvent) => {
      if (event.key !== "F6") return
      event.preventDefault()
      event.stopPropagation()
      viewport.current?.querySelector<HTMLElement>(FRONT_TOAST)?.focus()
    }
    window.addEventListener("keydown", onF6, true)
    return () => window.removeEventListener("keydown", onF6, true)
  }, [open, viewport])

  return (event: React.FocusEvent<HTMLDivElement>) => {
    const from = event.relatedTarget
    if (from && !event.currentTarget.contains(from)) cameFrom.current = from
  }
}

/** As a toast arrives, scrolls the focused control clear of it. */
function useFocusInView() {
  const { toasts } = ToastPrimitive.useToastManager()
  const front = toasts[0]?.id

  React.useEffect(() => {
    const focused = document.activeElement
    if (!front || !focused?.matches(":focus-visible")) return
    const { top, bottom } = focused.getBoundingClientRect()
    // Scrolled away already: a toast doesn't pull the page back to it.
    if (bottom < 0 || top > window.innerHeight) return
    focused.scrollIntoView({ block: "nearest" })
  }, [front])
}

function ToastViewport({
  className,
  onFocus,
  ...props
}: Omit<ToastPrimitive.Viewport.Props, "ref">) {
  const viewport = React.useRef<HTMLDivElement>(null)
  const rememberFocus = useFocusReturn(viewport)
  useFocusInView()

  return (
    <ToastPrimitive.Viewport
      ref={viewport}
      data-slot="toast-viewport"
      onFocus={(event) => {
        rememberFocus(event)
        onFocus?.(event)
      }}
      className={cn(
        "pointer-events-none fixed right-[calc(--spacing(4)+env(safe-area-inset-right))] bottom-[calc(--spacing(4)+env(safe-area-inset-bottom))] left-[calc(--spacing(4)+env(safe-area-inset-left))] z-60 mx-auto w-auto max-w-sm outline-none sm:left-auto sm:mx-0 sm:w-full",
        className
      )}
      {...props}
    />
  )
}

function Toast({ className, ...props }: ToastPrimitive.Root.Props) {
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      className={cn(
        "glass group/toast pointer-events-auto [--glass:var(--glass-toast)] absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom rounded-xl text-body text-popover-foreground shadow-lg select-none",
        focusRing,
        "[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc(var(--toast-offset-y)*-1+calc(var(--toast-index)*var(--gap)*-1)+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
        "h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-(var(--toast-index)*var(--peek))-(var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_var(--toast-move)_var(--ease-out),opacity_var(--toast-move)_var(--ease-out),height_var(--duration-fast)_var(--ease-out)]",
        // Arriving takes --duration-slow, leaving --duration-base.
        "[--toast-move:var(--duration-slow)] data-ending-style:[--toast-move:var(--duration-base)]",
        // Reduced motion: only opacity changes; the slides below are
        // motion-safe, so each toast fades where it is (or where the finger
        // left it).
        "motion-reduce:[transition:opacity_var(--toast-move)_var(--ease-out)] motion-reduce:data-starting-style:opacity-0 motion-reduce:data-ending-style:opacity-0",
        // A swiped toast leaves from where the finger let go (as the
        // motion-safe swipe rules below, without the slide away).
        "motion-reduce:data-ending-style:data-swipe-direction:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--toast-swipe-movement-y))] motion-reduce:data-expanded:data-ending-style:data-swipe-direction:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
        "after:absolute after:top-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
        "data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-movement-x))_translateY(var(--offset-y))]",
        "data-limited:opacity-0 motion-safe:data-starting-style:[transform:translateY(150%)]",
        "motion-safe:[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(150%)]",
        "motion-safe:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "motion-safe:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
        "motion-safe:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
        "motion-safe:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
        "motion-safe:data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-movement-y)+150%))]",
        "motion-safe:data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-movement-x)-150%))_translateY(var(--offset-y))]",
        "motion-safe:data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-movement-x)+150%))_translateY(var(--offset-y))]",
        "motion-safe:data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-movement-y)-150%))]",
        className
      )}
      {...props}
    />
  )
}

function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot="toast-content"
      className={cn(
        "flex h-full items-center gap-3 overflow-hidden p-4 transition-opacity duration-(--duration-base) ease-out data-behind:opacity-0 data-expanded:opacity-100",
        className
      )}
      {...props}
    />
  )
}

function ToastTitle({ className, ...props }: ToastPrimitive.Title.Props) {
  return (
    <ToastPrimitive.Title
      data-slot="toast-title"
      className={cn("text-body-strong", className)}
      {...props}
    />
  )
}

function ToastDescription({
  className,
  ...props
}: ToastPrimitive.Description.Props) {
  return (
    <ToastPrimitive.Description
      data-slot="toast-description"
      className={cn("text-body text-muted-foreground", className)}
      {...props}
    />
  )
}

function ToastAction({
  className,
  render,
  ...props
}: ToastPrimitive.Action.Props) {
  return (
    <ToastPrimitive.Action
      data-slot="toast-action"
      render={render ?? <Button variant="outline" size="sm" />}
      className={cn("shrink-0", className)}
      {...props}
    />
  )
}

function ToastClose({
  className,
  children,
  render,
  ...props
}: ToastPrimitive.Close.Props) {
  return (
    <ToastPrimitive.Close
      data-slot="toast-close"
      aria-label="Close toast"
      aria-hidden={false}
      render={render ?? <Button variant="ghost" size="icon-sm" />}
      className={cn(
        "relative shrink-0 text-muted-foreground after:absolute after:-inset-2 after:content-[''] hover:text-foreground",
        className
      )}
      {...props}
    >
      {children ?? <XIcon aria-hidden="true" />}
    </ToastPrimitive.Close>
  )
}

// Base UI's toast types, each with its icon. A type not listed (or none)
// shows no icon.
const TOAST_ICONS: Record<string, React.ReactNode> = {
  success: <CheckCircleIcon aria-hidden="true" />,
  info: <InfoIcon aria-hidden="true" />,
  warning: <WarningIcon aria-hidden="true" />,
  error: <XCircleIcon className="text-destructive" aria-hidden="true" />,
  loading: (
    <SpinnerIcon
      className="animate-spin motion-reduce:animate-pulse"
      aria-hidden="true"
    />
  ),
}

function ToastIcon({ type }: { type: string | undefined }) {
  const icon = type === undefined ? undefined : TOAST_ICONS[type]
  if (icon === undefined) return null
  return (
    <span
      data-slot="toast-icon"
      className="shrink-0 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-5"
    >
      {icon}
    </span>
  )
}

// One toast in the standard layout: icon, title and description, action,
// close. ToastList renders one per toast the manager holds.
function ToastItem({ toast }: { toast: ToastPrimitive.Root.ToastObject }) {
  return (
    <Toast toast={toast}>
      <ToastContent>
        <ToastIcon type={toast.type} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <ToastTitle />
          <ToastDescription />
        </div>
        <ToastAction />
        <ToastClose />
      </ToastContent>
    </Toast>
  )
}

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager()
  return toasts.map((item) => <ToastItem key={item.id} toast={item} />)
}

function Toaster({
  children,
  toastManager = toast,
  ...props
}: ToastPrimitive.Provider.Props) {
  return (
    <ToastProvider toastManager={toastManager} {...props}>
      {children}
      <ToastPortal>
        <ToastViewport>
          <ToastList />
        </ToastViewport>
      </ToastPortal>
    </ToastProvider>
  )
}

export {
  Toaster,
  Toast,
  ToastAction,
  ToastClose,
  ToastContent,
  ToastDescription,
  ToastItem,
  ToastList,
  ToastPortal,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  createToastManager,
  toast,
}
