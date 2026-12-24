import { createFileRoute } from "@tanstack/react-router"
import { signInCsp } from "#/lib/csp"
import { pageAfter } from "#/lib/sign-in-page"
import { SignIn } from "#/modules/foundation/ui/sign-in/sign-in"

// DN-17 (F14). Always opened as a page of its own, never by the router from
// inside the app, and left the same way: its policy lets Turnstile's frame
// in, and a page keeps the policy it was loaded with.
export const Route = createFileRoute("/sign-in")({
  head: () => ({ meta: [{ title: "Sign in · Driftnet" }] }),
  headers: ({ ssr }) =>
    ssr?.nonce
      ? { "Content-Security-Policy": signInCsp(ssr.nonce) }
      : undefined,
  validateSearch: ({ why }: Record<string, unknown>) => ({
    why: why === "signed-out" ? ("signed-out" as const) : undefined,
  }),
  component: SignInPage,
})

function SignInPage() {
  const { why = null } = Route.useSearch()
  return <SignIn onDone={intoTheApp} trouble={why} />
}

/** In place of this page: Back shouldn't come here again. */
function intoTheApp() {
  const { search, origin } = window.location
  window.location.replace(pageAfter(search, origin))
}
