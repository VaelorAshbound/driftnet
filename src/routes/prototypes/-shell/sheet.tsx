// DN-11 prototype: a bottom sheet on the native <dialog>, so focus, Escape
// and the inert page come from the browser. Each variant styles it through
// its class; CSS animates the open and close (@starting-style).
import { useEffect, useRef, type ReactNode } from "react"

export function Sheet({
  open,
  onClose,
  label,
  className,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  className: string
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  return (
    <dialog
      ref={dialog}
      className={className}
      aria-label={label}
      onClose={onClose}
      onCancel={onClose}
    >
      {/* A tap outside the panel closes the sheet; Escape does too. */}
      <button
        type="button"
        className="sheet-scrim"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
      />
      <div className="sheet-panel">
        <div className="sheet-grabber" aria-hidden="true" />
        {children}
      </div>
    </dialog>
  )
}
