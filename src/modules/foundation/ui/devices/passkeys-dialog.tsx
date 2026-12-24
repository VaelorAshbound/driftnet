import { AlertDialogAction } from "#/components/ui/alert-dialog"
import { Spinner } from "#/components/ui/spinner"
import { CONFIRM, DeviceDialog } from "./device-dialog"
import type { PasskeysFlow, PasskeysState } from "./passkeys-flow"

/** What the dialog says, and its way out. */
export function wordsFor({ dialog, target, passkeys }: PasskeysState) {
  if (dialog === "add")
    return {
      title: "Add a passkey",
      text: "Use your fingerprint or screen lock to make a passkey for this device.",
      no: "Cancel",
    }
  if (dialog === "confirm") return CONFIRM
  const after =
    passkeys && passkeys.length > 1
      ? "On that device you’ll sign in with your password and a code, until you add a new passkey there."
      : "This is your last passkey. You’ll sign in with your password and a code everywhere."
  return {
    title: `Remove ${target?.name ?? "this passkey"}?`,
    text: `${after} If that device is signed in, it stays so: sign it out under Signed-in devices.`,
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
  const waiting = dialog !== "remove"
  return (
    <DeviceDialog
      {...{ open, waiting, busy, offline }}
      {...wordsFor(state)}
      onCancel={flow.cancel}
      finalFocus={flow.afterDialog}
    >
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
    </DeviceDialog>
  )
}
