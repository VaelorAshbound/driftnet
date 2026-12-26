import { expect, test, vi } from "vite-plus/test"
import { comes, goes } from "./kept-focus.ts"

// DN-74: in a browser: notes-on-the-page.browser.test.tsx.
const aField = (id: string) => ({
  id,
  focus: vi.fn<() => void>(),
  setSelectionRange: vi.fn<() => void>(),
  selectionStart: 3,
  selectionEnd: 5,
})

test("the same field, drawn anew: the focus and the cursor come along", () => {
  const [old, next] = [aField("a"), aField("a")]
  goes(old, { activeElement: old })
  comes(next)
  expect(next.focus).toHaveBeenCalledWith({ preventScroll: true })
  expect(next.setSelectionRange).toHaveBeenCalledWith(3, 5)
})

test("another field, one without the focus, or later: nothing moves", async () => {
  const [old, next] = [aField("a"), aField("a")]
  comes(next)
  goes(old, { activeElement: null })
  comes(next)
  goes(old, { activeElement: old })
  const other = aField("b")
  comes(other)
  await Promise.resolve()
  comes(next)
  expect(next.focus).not.toHaveBeenCalled()
  expect(other.focus).not.toHaveBeenCalled()
})
