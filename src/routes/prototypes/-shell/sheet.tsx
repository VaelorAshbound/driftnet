// DN-11 prototype, step 8: the sheet. Tapping a draft's pencil opens it to
// edit the subject and message. Four looks (stage.css, .sheet-a to -d):
// A docked glass, B floating glass, C full screen, D docked paper.
//
// A native modal <dialog>: the browser traps focus, makes the page behind
// inert, closes on Escape or a tap on the dimmed page (closedby="any")
// and returns focus to the pencil. Open and close
// are CSS transitions (@starting-style, display allow-discrete), so they
// can be interrupted. The grabber drags it 1:1; on release the throw
// decides, by where a throw at that speed would come to rest, not where the
// finger let go. Dragging up meets growing resistance instead of a wall.
import { useEffect, useRef, type PointerEvent } from "react"
import type { Draft } from "./data"
import { ActionIcon } from "./icons"

export type SheetLook = "a" | "b" | "c" | "d"

/** Which draft is open, and a counter so the same draft can open again. */
export type Editing = { draft: Draft; n: number }

type Drag = { pointer: number; startY: number; y: number; t: number; v: number }

/** Past the top the sheet follows less and less. */
function rubber(over: number, size: number) {
  return (over * size * 0.55) / (size + 0.55 * Math.abs(over))
}

export function Sheet({
  look,
  editing,
}: {
  look: SheetLook
  editing: Editing | null
}) {
  const sheet = useRef<HTMLDialogElement>(null)
  const drag = useRef<Drag | null>(null)

  useEffect(() => {
    const element = sheet.current
    if (editing && element && !element.open) element.showModal()
  }, [editing])

  const close = () => sheet.current?.close()

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = {
      pointer: event.pointerId,
      startY: event.clientY,
      y: 0,
      t: event.timeStamp,
      v: 0,
    }
    if (sheet.current) sheet.current.style.transition = "none"
  }
  const onMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current
    const element = sheet.current
    if (!state || !element || state.pointer !== event.pointerId) return
    const raw = event.clientY - state.startY
    const y = raw >= 0 ? raw : rubber(raw, element.offsetHeight)
    const dt = event.timeStamp - state.t
    if (dt > 0) state.v = 0.7 * (((y - state.y) / dt) * 1000) + 0.3 * state.v
    state.y = y
    state.t = event.timeStamp
    element.style.translate = `0 ${y}px`
  }
  const onUp = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current
    const element = sheet.current
    if (!state || !element || state.pointer !== event.pointerId) return
    drag.current = null
    // Where a throw at this speed comes to rest (scroll-style decay).
    const rest = state.y + (state.v / 1000) * (0.998 / (1 - 0.998))
    // Clearing the inline values hands the sheet back to the stylesheet,
    // which animates on from where the finger left it.
    element.style.transition = ""
    element.style.translate = ""
    if (rest > element.offsetHeight * 0.5) close()
  }

  const draft = editing?.draft
  const full = look === "c"
  const closeButton = (
    <button
      type="button"
      className="s-round s-btn-quiet"
      aria-label="Close"
      onClick={close}
    >
      <ActionIcon name="close" />
    </button>
  )

  return (
    <dialog
      ref={sheet}
      className={`s-sheet sheet-${look}${look === "a" || look === "b" ? " s-frost" : ""}`}
      aria-labelledby="sheet-title"
      closedby="any"
    >
      {editing && draft ? (
        <form
          key={editing.n}
          className="s-sheet-in"
          onSubmit={(event) => event.preventDefault()}
        >
          {full ? null : (
            <div
              className="s-grab"
              aria-hidden="true"
              onPointerDown={onDown}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
            />
          )}
          <header className="s-sheet-head">
            {full ? closeButton : null}
            <div className="s-sheet-title">
              <p className="t-meta">Draft to</p>
              <h2 id="sheet-title" className="t-head">
                {draft.contact} · {draft.company}
              </h2>
            </div>
            {full ? null : closeButton}
          </header>
          <label className="s-field">
            <span className="t-meta">Subject</span>
            <input name="subject" defaultValue={draft.subject} />
          </label>
          <label className="s-field s-field-grow">
            <span className="t-meta">Message</span>
            <textarea name="body" rows={6} defaultValue={draft.preview} />
          </label>
          <p className="t-meta">Your changes are kept as you type.</p>
          <button type="button" className="s-btn s-btn-main" onClick={close}>
            Send
          </button>
        </form>
      ) : null}
    </dialog>
  )
}
