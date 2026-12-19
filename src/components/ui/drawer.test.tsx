import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerOverlay,
  DrawerSwipeHandle,
  DrawerTitle,
  DrawerTrigger,
} from "./drawer"

// DN-13 T8, on the server: a closed sheet renders only its trigger, with
// no style attribute (the CSP). Base UI styles the open sheet from the
// client, which the CSP allows.
describe("Drawer renders on the server", () => {
  test("closed: the trigger only, no style attribute", () => {
    const html = renderToString(
      <Drawer>
        <DrawerTrigger>Edit offer</DrawerTrigger>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Edit offer</DrawerTitle>
            <DrawerDescription>Name and price range.</DrawerDescription>
          </DrawerHeader>
          <DrawerFooter>
            <DrawerClose>Cancel</DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    )
    expect(html).toMatch(/^<button [^>]*data-slot="drawer-trigger"/)
    expect(html).not.toContain("Name and price range.")
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("open, it renders nothing until the browser: the portal waits", () => {
    const html = renderToString(
      <Drawer defaultOpen>
        <DrawerContent>
          <DrawerTitle>Edit offer</DrawerTitle>
        </DrawerContent>
      </Drawer>
    )
    expect(html).toBe("")
  })

  test("the overlay alone writes Base UI's style: keep it in DrawerContent", () => {
    // Base UI puts user-select and the swipe variables in a style
    // attribute, which the CSP blocks in server HTML. DrawerContent renders
    // the overlay inside the portal, in the browser only (above).
    const html = renderToString(
      <Drawer defaultOpen>
        <DrawerOverlay />
      </Drawer>
    )
    expect(html).toMatch(/^<div [^>]*style="[^"]*--drawer-swipe-progress/)
  })

  test("its other parts, open: no style attribute", () => {
    const html = renderToString(
      <Drawer defaultOpen>
        <DrawerSwipeHandle />
        <DrawerHeader>
          <DrawerTitle>Edit offer</DrawerTitle>
          <DrawerDescription>Name and price range.</DrawerDescription>
        </DrawerHeader>
        <DrawerFooter>
          <DrawerClose>Cancel</DrawerClose>
        </DrawerFooter>
      </Drawer>
    )
    for (const part of [
      "drawer-swipe-handle",
      "drawer-title",
      "drawer-description",
      "drawer-close",
    ])
      expect(html).toContain(`data-slot="${part}"`)
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("its content outside a Drawer is a mistake that says so", () => {
    expect(() => renderToString(<DrawerContent>Edit</DrawerContent>)).toThrow(
      "useDrawer must be used within a Drawer."
    )
  })
})
