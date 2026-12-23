import { expect, test } from "vite-plus/test"
import { noMenuOnHold } from "./hold.ts"

const APP = "https://app.example.com"

/** Whether the browser's menu stays for this press; `link` is where the link
 *  under it leads, if there is one. */
function menuStays(pointerType: string | undefined, link: string | null) {
  let stays = true
  const target = { closest: () => link && { origin: new URL(link).origin } }
  const preventDefault = () => (stays = false)
  noMenuOnHold({ nativeEvent: { pointerType }, target, preventDefault }, APP)
  return stays
}

test("a finger or a pen on the app's own link: none", () => {
  expect(menuStays("touch", `${APP}/more/jobs`)).toBe(false)
  expect(menuStays("pen", `${APP}/more/jobs`)).toBe(false)
})

test("the mouse, the menu key and a browser that doesn't say: as ever", () => {
  const stays = ["mouse", "", undefined].map((pointer) =>
    menuStays(pointer, `${APP}/more/jobs`)
  )
  expect(stays).toEqual([true, true, true])
})

test("a finger on what leaves the app, or on no link: as ever", () => {
  const stays = [
    "https://example.com/more/jobs",
    "mailto:owner@example.com",
    "tel:+15550100",
    null,
  ].map((link) => menuStays("touch", link))
  expect(stays).toEqual([true, true, true, true])
})
