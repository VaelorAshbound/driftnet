import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogOverlay,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "./alert-dialog"

// DN-13 T8, on the server: closed, only the trigger; open, nothing until
// the browser (the portal waits), so no style attribute reaches the CSP.
describe("AlertDialog renders on the server", () => {
  test("closed: the trigger only, no style attribute", () => {
    const html = renderToString(
      <AlertDialog>
        <AlertDialogTrigger>Remove passkey</AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>
    )
    expect(html).toMatch(/^<button [^>]*data-slot="alert-dialog-trigger"/)
    expect(html).not.toContain("Remove this passkey?")
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("open, it renders nothing until the browser", () => {
    const html = renderToString(
      <AlertDialog defaultOpen>
        <AlertDialogContent>
          <AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
        </AlertDialogContent>
      </AlertDialog>
    )
    expect(html).toBe("")
  })

  test("the overlay alone writes Base UI's style: keep it in the content", () => {
    const html = renderToString(
      <AlertDialog defaultOpen>
        <AlertDialogOverlay />
      </AlertDialog>
    )
    expect(html).toMatch(/^<div [^>]*style=/)
  })

  test("its other parts, open: no style attribute", () => {
    const html = renderToString(
      <AlertDialog defaultOpen>
        <AlertDialogHeader>
          <AlertDialogMedia>•</AlertDialogMedia>
          <AlertDialogTitle>Remove this passkey?</AlertDialogTitle>
          <AlertDialogDescription>
            It stops working at once.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction>Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialog>
    )
    for (const part of [
      "alert-dialog-media",
      "alert-dialog-title",
      "alert-dialog-description",
      "alert-dialog-cancel",
      "alert-dialog-action",
    ])
      expect(html).toContain(`data-slot="${part}"`)
    expect(html).not.toMatch(/\sstyle=/)
  })
})
