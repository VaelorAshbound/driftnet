import { createFileRoute } from "@tanstack/react-router"
import { ConfirmEmail } from "#/modules/foundation/ui/sign-in/confirm-email"

// DN-19: opened from a mail, maybe where nobody is signed in
// (src/server/entry.ts).
export const Route = createFileRoute("/confirm-email")({
  head: () => ({ meta: [{ title: "Change your email · Driftnet" }] }),
  component: ConfirmEmail,
})
