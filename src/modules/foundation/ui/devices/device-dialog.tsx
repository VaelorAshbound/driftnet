import { FingerprintIcon } from "@phosphor-icons/react"
import type { ComponentProps, ReactNode } from "react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogPortal,
  AlertDialogTitle,
} from "#/components/ui/alert-dialog"
import { cn } from "#/lib/utils"
import { FingerSpot } from "../finger-spot"
import { OFFLINE } from "../connection"
import { DIALOG } from "./passkeys-flow"

export const CONFIRM = {
  title: "Confirm it’s you",
  text: "You signed in a while ago. Use your fingerprint or screen lock to go on. Nothing changes if you cancel.",
  no: "Cancel",
}

/** A question, or the wait for the device's own prompt (`waiting`): then the
 *  finger has a spot of its own below. */
export function DeviceDialog({
  open,
  waiting,
  title,
  text,
  no,
  busy,
  offline,
  onCancel,
  finalFocus,
  children,
}: {
  open: boolean
  waiting: boolean
  title: string
  text: string
  /** The way out. */
  no: string
  busy: boolean
  offline: boolean
  onCancel: (() => void) | undefined
  finalFocus?: ComponentProps<typeof AlertDialogContent>["finalFocus"]
  /** What does it, beside the way out. */
  children?: ReactNode
}) {
  return (
    <AlertDialog open={open} onOpenChange={onCancel}>
      <AlertDialogContent
        // Higher up while the finger has its own spot below.
        className={cn("wrap-anywhere", waiting && "thumb-reader:top-1/3")}
        finalFocus={finalFocus}
      >
        <AlertDialogHeader>
          {waiting ? (
            <AlertDialogMedia className="thumb-reader:hidden">
              <FingerprintIcon
                aria-hidden="true"
                className="motion-safe:animate-pulse"
              />
            </AlertDialogMedia>
          ) : null}
          <AlertDialogTitle id={DIALOG} tabIndex={-1} className="outline-none">
            {title}
          </AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
          <output className="text-body empty:sr-only">
            {offline ? OFFLINE : null}
          </output>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel
            aria-disabled={busy}
            className="aria-disabled:opacity-50"
          >
            {no}
          </AlertDialogCancel>
          {children}
        </AlertDialogFooter>
      </AlertDialogContent>
      <AlertDialogPortal>{waiting ? <FingerSpot /> : null}</AlertDialogPortal>
    </AlertDialog>
  )
}
