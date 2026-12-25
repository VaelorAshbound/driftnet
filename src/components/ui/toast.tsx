import {
  Toast as ToastPrimitive,
  type ToastManager,
  type ToastManagerUpdateOptions,
} from "@base-ui/react/toast"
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
import {
  type Focusable,
  giveBackFocus,
  makeRoom,
  onNearEdge,
  onScreen,
  watchFocus,
} from "./toast-focus"

// shadcn's base-nova Toast, restyled to docs/design/tokens.md (DN-13 T8):
// "Offer removed. Undo" and the like. Glass with shadow-lg, radius xl,
// above everything (z 60). It arrives from below in --duration-slow on
// --ease-out and leaves in --duration-base; under reduced motion it only
// fades where it is: no slide, no height animation (the prototype kept
// one; we don't), and a swipe still follows the finger. It keeps clear of
// the phone's gesture bar and notch (safe areas). Base UI's viewport is a polite
// live region, named Messages by us, there before any toast. Base UI hides
// the close button from screen readers until the stack expands; ours is
// always visible, so it is always in the accessibility tree too.
//
// The accessibility audit of /dev/kit (T9) added three rules. A toast with
// an action stays until it is closed: 5 seconds is too short to find Undo
// with a screen reader. When a toast closes with focus inside, focus goes
// back to where it came from (Base UI 1.9 does that only after F6). And a
// toast never covers the control that has focus: pages leave --toast-room
// at their end (app.css), and while a sheet or dialog is open toasts rest
// at the top of the screen, clear of its buttons: --side turns the stack,
// its slides and the swipe over (1 at the bottom, -1 at the top).

type Timed = Pick<ToastManagerUpdateOptions<object>, "actionProps" | "timeout">

/** An action given (or taken away) sets the timer: none, or the usual one. */
function timed<Options extends Timed>(options: Options): Options {
  if (!("actionProps" in options)) return options
  const usual = options.actionProps ? 0 : undefined
  return { ...options, timeout: options.timeout ?? usual }
}

/**
 * `timed` for what a promise's toast says once it settles. Base UI keeps
 * what the result doesn't name, so the loading toast's action (Cancel) is
 * taken away here: there is nothing left to cancel.
 */
function timedResult<Value, Options extends Timed & { description?: unknown }>(
  result: string | Options | ((value: Value) => string | Options),
  wasAction: boolean
) {
  const apply = (said: string | Options) => {
    const plain = typeof said === "string"
    if (!wasAction) return plain ? said : timed(said)
    const options = plain ? ({ description: said } as Options) : said
    return timed({ actionProps: undefined, ...options })
  }
  return typeof result === "function"
    ? (value: Value) => apply(result(value))
    : apply(result)
}

/** Base UI's manager, but a toast with an action (`actionProps`) stays. */
function createToastManager<
  Data extends object = object,
>(): ToastManager<Data> {
  const manager = ToastPrimitive.createToastManager<Data>()
  return {
    ...manager,
    add: (options) => manager.add(timed(options)),
    update: (id, updates) =>
      manager.update(
        id,
        typeof updates === "function"
          ? (before) => timed(updates(before))
          : timed(updates)
      ),
    promise: (promise, { loading, success, error }) => {
      const hasAction = typeof loading !== "string" && !!loading.actionProps
      return manager.promise(promise, {
        loading,
        success: timedResult(success, hasAction),
        error: timedResult(error, hasAction),
      })
    },
  }
}

const toast = createToastManager()

function ToastProvider({ ...props }: ToastPrimitive.Provider.Props) {
  return <ToastPrimitive.Provider {...props} />
}

function ToastPortal({ ...props }: ToastPrimitive.Portal.Props) {
  return <ToastPrimitive.Portal data-slot="toast-portal" {...props} />
}

function ToastViewport({
  className,
  ...props
}: Omit<ToastPrimitive.Viewport.Props, "ref">) {
  const { toasts } = ToastPrimitive.useToastManager()
  const viewport = React.useRef<HTMLDivElement>(null)
  const cameFrom = React.useRef<Focusable>(null)
  const { some, closing, stack } = onScreen(toasts)

  React.useEffect(() => watchFocus(some, window, viewport, cameFrom), [some])
  React.useEffect(() => giveBackFocus(window, cameFrom), [closing])
  React.useEffect(() => makeRoom(stack, window), [stack])

  return (
    <ToastPrimitive.Viewport
      ref={viewport}
      data-slot="toast-viewport"
      // Base UI calls it "Notifications", like our screen of that name.
      aria-label="Messages"
      // Empty, it would be a stop with nothing to say (TalkBack, DN-44).
      tabIndex={some ? -1 : undefined}
      className={cn(
        "under-scrim:top-[calc(--spacing(4)+env(safe-area-inset-top))] under-scrim:bottom-auto [--side:1] under-scrim:[--side:-1]",
        "pointer-events-none fixed right-[calc(--spacing(4)+env(safe-area-inset-right))] bottom-(--toast-bottom) left-[calc(--spacing(4)+env(safe-area-inset-left))] z-60 mx-auto w-auto max-w-sm outline-none sm:left-auto sm:mx-0 sm:w-full",
        className
      )}
      {...props}
    />
  )
}

function Toast({ className, ...props }: ToastPrimitive.Root.Props) {
  const [edge, setEdge] = React.useState<"up" | "down">("down")
  return (
    <ToastPrimitive.Root
      data-slot="toast"
      swipeDirection={[edge, "right"]}
      onPointerDownCapture={onNearEdge(setEdge)}
      onKeyDown={(event) => {
        // Closes this toast (Base UI), not the sheet or dialog behind it,
        // which listens further up, on the document (DN-36).
        if (event.key === "Escape") event.nativeEvent.stopPropagation()
      }}
      className={cn(
        "glass group/toast pointer-events-auto [--glass:var(--glass-toast)] absolute right-0 bottom-0 z-[calc(1000-var(--toast-index))] w-full origin-bottom rounded-xl text-body text-popover-foreground shadow-lg select-none",
        focusRing,
        "[--gap:0.75rem] [--height:var(--toast-frontmost-height,var(--toast-height))] [--offset-y:calc((var(--toast-offset-y)+var(--toast-index)*var(--gap))*-1*var(--side)+var(--toast-swipe-movement-y))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
        "h-(--height) [transform:translateX(var(--toast-swipe-movement-x))_translateY(calc(var(--toast-swipe-movement-y)-var(--side)*(var(--toast-index)*var(--peek)+var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_var(--toast-move)_var(--ease-out),opacity_var(--toast-move)_var(--ease-out),height_var(--duration-fast)_var(--ease-out)]",
        "under-scrim:top-0 under-scrim:bottom-auto under-scrim:origin-top under-scrim:animate-toast-top after-scrim:animate-toast-bottom under-scrim:after:top-auto under-scrim:after:bottom-full",
        // Leaving as its sheet closes, it is gone at once: the rest of its
        // slide would show at the bottom.
        "after-scrim:data-ending-style:animate-none after-scrim:data-ending-style:opacity-0 after-scrim:data-ending-style:[transition:none]",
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
        "data-limited:opacity-0 motion-safe:data-starting-style:[transform:translateY(calc(150%*var(--side)))]",
        "motion-safe:[&[data-ending-style]:not([data-limited]):not([data-swipe-direction])]:[transform:translateY(calc(150%*var(--side)))]",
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

// The words keep six letters' width: with large text the buttons go under
// them, at the end of the row (WCAG 1.4.4).
function ToastContent({ className, ...props }: ToastPrimitive.Content.Props) {
  return (
    <ToastPrimitive.Content
      data-slot="toast-content"
      className={cn(
        "flex h-full flex-wrap items-center justify-end gap-3 overflow-hidden p-4 transition-opacity duration-(--duration-base) ease-out data-behind:opacity-0 data-expanded:opacity-100",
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
        <div className="flex min-w-[min(6rem,100%)] flex-[1_1_6rem] flex-col gap-1">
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
