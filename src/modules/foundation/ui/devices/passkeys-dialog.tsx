import { FingerprintIcon } from "@phosphor-icons/react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogMedia,
  AlertDialogPortal,
  AlertDialogTitle,
} from "#/components/ui/alert-dialog"
import { Spinner } from "#/components/ui/spinner"
import { cn } from "#/lib/utils"
import { FingerSpot } from "../finger-spot"
import {
  DIALOG,
  OFFLINE,
  type PasskeysFlow,
  type PasskeysState,
} from "./passkeys-flow"

/** What the dialog says, and its way out. */
export function wordsFor({ dialog, target, passkeys }: PasskeysState) {
  if (dialog === "add")
    return {
      title: "Add a passkey",
      text: "Use your fingerprint or screen lock to make a passkey for this device.",
      no: "Cancel",
    }
  if (dialog === "confirm")
    return {
      title: "Confirm it’s you",
      text: "You signed in a while ago. Use your fingerprint or screen lock to go on. Nothing changes if you cancel.",
      no: "Cancel",
    }
  return {
    title: `Remove ${target?.name ?? "this passkey"}?`,
    text:
      passkeys && passkeys.length > 1
        ? "On that device you’ll sign in with your password and a code, until you add a new passkey there."
        : "This is your last passkey. You’ll sign in with your password and a code everywhere.",
    no: "Keep it",
  }
}

/** One dialog for all three: its words change where it stands. */
export default function PasskeysDialog({
  state,
  flow,
}: {
  state: PasskeysState
  flow: PasskeysFlow
}) {
  const { open, dialog, busy, offline } = state
  const { title, text, no } = wordsFor(state)
  const waiting = dialog !== "remove"
  return (
    <AlertDialog open={open} onOpenChange={flow.cancel}>
      <AlertDialogContent
        // Higher up while the finger has its own spot below.
        className={cn("wrap-anywhere", waiting && "thumb-reader:top-1/3")}
        finalFocus={flow.afterDialog}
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
          {waiting ? null : (
            <AlertDialogAction
              variant="destructive"
              disabled={busy || offline}
              focusableWhenDisabled
              onClick={flow.remove}
            >
              {busy ? <Spinner aria-label="Removing" /> : null}
              Remove passkey
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
      <AlertDialogPortal>{waiting ? <FingerSpot /> : null}</AlertDialogPortal>
    </AlertDialog>
  )
}
