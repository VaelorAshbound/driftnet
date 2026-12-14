// shadcn/ui's toast (base flavour), the same shape on the same primitive:
// a global `toast` manager from Base UI's createToastManager, and a
// <Toaster /> that renders the provider, portal, viewport and list. Base UI
// brings the timer (paused while a toast is touched or focused, and while
// the page is hidden), swipe to dismiss, F6 to reach the toasts, and polite
// announcements. The list is shadcn's ToastList part for part (icon, title,
// outline action, ghost close), minus the description line, which the
// owner cut (step 9, E). stage.css styles the parts (.s-toast*); DN-13
// swaps in `shadcn add toast`.
import { Toast as ToastPrimitive } from "@base-ui/react/toast"
import type { ReactNode, RefObject } from "react"
import { ActionIcon } from "./icons"

export const toast = ToastPrimitive.createToastManager()

/** How long a Send waits for an Undo before the email goes out. */
export const SEND_DELAY_MS = 5000

function ToastList() {
  const { toasts } = ToastPrimitive.useToastManager()
  return toasts.map((item) => (
    <ToastPrimitive.Root key={item.id} toast={item} className="s-toast s-frost">
      <ToastPrimitive.Content className="s-toast-content">
        <span className="s-toast-icon" aria-hidden="true">
          <ActionIcon name="send" />
        </span>
        <ToastPrimitive.Title className="s-toast-title" />
        <ToastPrimitive.Action className="s-toast-action" />
        <ToastPrimitive.Close className="s-toast-close" aria-label="Close">
          <ActionIcon name="close" />
        </ToastPrimitive.Close>
      </ToastPrimitive.Content>
    </ToastPrimitive.Root>
  ))
}

export function Toaster({
  container,
  children,
}: {
  container: RefObject<HTMLElement | null>
  children: ReactNode
}) {
  return (
    <ToastPrimitive.Provider toastManager={toast} timeout={SEND_DELAY_MS}>
      {children}
      <ToastPrimitive.Portal container={container}>
        <ToastPrimitive.Viewport className="s-toasts">
          <ToastList />
        </ToastPrimitive.Viewport>
      </ToastPrimitive.Portal>
    </ToastPrimitive.Provider>
  )
}
