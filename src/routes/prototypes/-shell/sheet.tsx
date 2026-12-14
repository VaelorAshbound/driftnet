// DN-11 prototype: a glass sheet on the native <dialog>, so focus, Escape
// and the inert page come from the browser. CSS animates the rise and the
// fall (its styles left with round 2's chrome.css; step 8 restyles it). The grabber drags it 1:1; on release the throw decides:
// where the sheet would come to rest, not where the finger let go.
import { useEffect, useRef, type PointerEvent, type ReactNode } from "react"

type Drag = { pointer: number; startY: number; y: number; t: number; v: number }

/** Past the top the sheet follows less and less. */
function rubber(over: number, size: number) {
  return (over * size * 0.55) / (size + 0.55 * Math.abs(over))
}

export function Sheet({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId,
      startY: event.clientY,
      y: 0,
      t: event.timeStamp,
      v: 0,
    }
    if (panel.current) panel.current.style.transition = "none"
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current
    const element = panel.current
    if (!state || !element || state.pointer !== event.pointerId) return
    const raw = event.clientY - state.startY
    const y = raw >= 0 ? raw : rubber(raw, element.offsetHeight)
    const dt = event.timeStamp - state.t
    if (dt > 0) state.v = 0.7 * (((y - state.y) / dt) * 1000) + 0.3 * state.v
    state.y = y
    state.t = event.timeStamp
    element.style.transform = `translateY(${y}px)`
  }
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current
    const element = panel.current
    if (!state || !element || state.pointer !== event.pointerId) return
    drag.current = null
    // Where a throw at this speed comes to rest (scroll-style decay).
    const rest = state.y + (state.v / 1000) * (0.998 / (1 - 0.998))
    const close = rest > element.offsetHeight * 0.5
    element.style.transition = ""
    element.style.transform = ""
    if (close) dialog.current?.close()
  }

  return (
    <dialog
      ref={dialog}
      className="g-sheet"
      aria-label={label}
      onClose={onClose}
      onCancel={onClose}
    >
      {/* A tap outside the panel closes the sheet; Escape does too. */}
      <button
        type="button"
        className="g-scrim"
        aria-label="Close"
        tabIndex={-1}
        onClick={onClose}
      />
      <div ref={panel} className="g-sheet-panel">
        <div
          className="g-grab"
          aria-hidden="true"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
        />
        {children}
      </div>
    </dialog>
  )
}
