// DN-11 prototype, step 8: the sheet. Tapping a draft's pencil opens it to
// edit the subject and message. Built on shadcn's Drawer (drawer.tsx, Base
// UI underneath): swipe down to dismiss, Escape, a tap outside or the X
// close it, and focus returns to the pencil. Four looks (stage.css,
// .sheet-a to -d): A docked glass, B floating glass, C full screen,
// D docked paper.
import type { RefObject } from "react"
import type { Draft } from "./data"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerKeyboard,
  DrawerTitle,
} from "./drawer"
import { ActionIcon } from "./icons"

export type SheetLook = "a" | "b" | "c" | "d"

/** Which draft is open, and a counter so each opening starts fresh. The
 *  draft stays set after closing, so the sheet keeps its text while it
 *  slides away. */
export type Editing = { draft: Draft; n: number }

export function Sheet({
  look,
  editing,
  open,
  onOpenChange,
  onSend,
  container,
}: {
  look: SheetLook
  editing: Editing | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onSend: (draft: Draft) => void
  container: RefObject<HTMLElement | null>
}) {
  const full = look === "c"
  const glass = look === "a" || look === "b" ? " s-frost" : ""
  const close = (
    <DrawerClose className="s-round s-btn-quiet" aria-label="Close">
      <ActionIcon name="close" />
    </DrawerClose>
  )
  const draft = editing?.draft
  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle={!full}>
      <DrawerKeyboard>
        <DrawerContent
          container={container}
          className={`s-sheet sheet-${look}${glass}`}
        >
          {editing && draft ? (
            <form
              key={editing.n}
              className="s-sheet-in"
              onSubmit={(event) => event.preventDefault()}
            >
              <header className="s-sheet-head">
                {full ? close : null}
                <div className="s-sheet-title">
                  <DrawerDescription className="t-meta">
                    Draft to
                  </DrawerDescription>
                  <DrawerTitle className="t-head">
                    {draft.contact} · {draft.company}
                  </DrawerTitle>
                </div>
                {full ? null : close}
              </header>
              <label className="s-field">
                <span className="t-meta">Subject</span>
                <input name="subject" defaultValue={draft.subject} />
              </label>
              <label className="s-field">
                <span className="t-meta">Message</span>
                <textarea name="body" rows={6} defaultValue={draft.preview} />
              </label>
              <p className="t-meta">Your changes are kept as you type.</p>
              <DrawerClose
                className="s-btn s-btn-main"
                onClick={() => onSend(draft)}
              >
                Send
              </DrawerClose>
            </form>
          ) : null}
        </DrawerContent>
      </DrawerKeyboard>
    </Drawer>
  )
}
