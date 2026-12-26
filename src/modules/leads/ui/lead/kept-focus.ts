// A field that moves to another place on the page is drawn there anew. Who
// was writing in it goes on where they were (DN-74).
import { type RefObject, useLayoutEffect } from "react"

type Field = Pick<
  HTMLTextAreaElement,
  "id" | "focus" | "setSelectionRange" | "selectionStart" | "selectionEnd"
>

/** Only between the two halves of one drawing: the old one goes, the new one
 *  comes. */
let left: { id: string; start: number; end: number } | undefined

export function comes(field: Field) {
  if (left?.id !== field.id) return
  field.focus({ preventScroll: true })
  field.setSelectionRange(left.start, left.end)
}

export function goes(field: Field, page: { activeElement: unknown }) {
  if (page.activeElement !== field) return
  const { id, selectionStart: start, selectionEnd: end } = field
  left = { id, start, end }
  queueMicrotask(() => (left = undefined))
}

export function useKeptFocus(ref: RefObject<HTMLTextAreaElement | null>) {
  useLayoutEffect(() => {
    const field = ref.current
    if (!field) return
    comes(field)
    return () => goes(field, document)
  }, [ref])
}
