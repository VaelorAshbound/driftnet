import { createFileRoute } from "@tanstack/react-router"
import { signInFor } from "#/lib/sign-in-page"
import { ResetPassword } from "#/modules/foundation/ui/sign-in/reset-password"

// DN-19: opened from a mail, by nobody signed in (src/server/entry.ts).
export const Route = createFileRoute("/reset-password")({
  head: () => ({ meta: [{ title: "Set a new password · Driftnet" }] }),
  component: () => <ResetPassword onSaved={toSignIn} />,
})

/** In place of this page: its link is used up. A page load of its own, as
 *  the sign-in page has another policy (src/routes/sign-in.tsx). */
function toSignIn() {
  window.location.replace(signInFor(undefined, "password-saved"))
}
