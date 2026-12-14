// shadcn/ui's toast (base flavour), the same shape on the same primitive:
// a global `toast` manager from Base UI's createToastManager, and a
// <Toaster /> that renders the provider, portal, viewport and list. Base UI
// brings the timer (paused while a toast is touched or focused, and while
// the page is hidden), swipe to dismiss, F6 to reach the toasts, and polite
// announcements. stage.css styles the parts (.s-toast*) after shadcn's
// classes; DN-13 swaps in `shadcn add toast`.
import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import type { ReactNode, RefObject } from "react"
import { ActionIcon } from "./icons"

export const toast = ToastPrimitive.createToastManager()

/** How long a Send waits for an Undo before the email goes out. */
export const SEND_DELAY_MS = 5000

export type ToastLook = "a" | "b" | "c" | "d" | "e"

function ToastList({ look }: { look: ToastLook }) {
  const { toasts } = ToastPrimitive.useToastManager()
  if (look === "e")
    return toasts.map((item) => <StockToast key={item.id} item={item} />)
  return toasts.map((item) => (
    <ToastPrimitive.Root
      key={item.id}
      toast={item}
      className={`s-toast${look === "d" ? "" : " s-frost"}`}
      swipeDirection={look === "d" ? "up" : ["down", "left", "right"]}
    >
      <ToastPrimitive.Content className="s-toast-content">
        <div className="s-toast-text">
          <ToastPrimitive.Title className="s-toast-title" />
          {look === "c" || look === "d" ? (
            <p className="s-toast-left" aria-hidden="true" />
          ) : null}
        </div>
        <ToastPrimitive.Action className="s-toast-action" />
        {look === "c" ? (
          <span className="s-toast-bar" aria-hidden="true" />
        ) : null}
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  ))
}

/** E: shadcn's own ToastList, part for part: icon, title over description,
 *  an outline action, a ghost close button. */
function StockToast({ item }: { item: ToastPrimitive.Root.ToastObject }) {
  return (
    <ToastPrimitive.Root toast={item} className="s-toast s-frost">
      <ToastPrimitive.Content className="s-toast-content">
        <span className="s-toast-icon" aria-hidden="true">
          <ActionIcon name="send" />
        </span>
        <div className="s-toast-text">
          <ToastPrimitive.Title className="s-toast-title" />
          <ToastPrimitive.Description className="s-toast-desc" />
        </div>
        <ToastPrimitive.Action className="s-toast-action" />
        <ToastPrimitive.Close className="s-toast-close" aria-label="Close">
          <ActionIcon name="close" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  )
}

export function Toaster({
  look,
  container,
  children,
}: {
  look: ToastLook
  container: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  return (
    <ToastPrimitive.Provider toastManager={toast} timeout={SEND_DELAY_MS}>
      {children}
      <ToastPrimitive.Portal container={container}>
        <ToastPrimitive.Viewport
          className={`s-toasts toasts-${look}`}
          data-look={look}
        >
          <ToastList look={look} />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  )
}

/** The Undo button's label: B wraps it in a ring that drains as the
 *  seconds run out. */
export function undoLabel(look: ToastLook): ReactNode {
  if (look !== "b") return "Undo"
  return (
    <>
      <svg className="s-ring" viewBox="0 0 36 36" aria-hidden="true">
        <circle cx="18" cy="18" r="15" pathLength="100" />
      </svg>
      Undo
    </>
  )
}
