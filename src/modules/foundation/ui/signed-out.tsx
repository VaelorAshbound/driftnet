import { buttonVariants } from "#/components/ui/button"
import { toast } from "#/components/ui/toast"
import { signInFor } from "#/lib/sign-in-page"

const SIGNED_OUT = "signed-out"

/** Signed out, with something on the page that leaving would lose (DN-51).
 *  It stays until you are signed in again, or close it. */
export function saySignedOut(toasts: Pick<typeof toast, "add"> = toast) {
  toasts.add({
    id: SIGNED_OUT,
    title: "You’re signed out. What’s on this page stays here.",
    description: (
      <a
        href={signInFor()}
        target="_blank"
        rel="noopener"
        className={buttonVariants({ variant: "outline", size: "sm" })}
      >
        Sign in, in a new tab
      </a>
    ),
    timeout: 0,
  })
}

export function saySignedIn(toasts: Pick<typeof toast, "close"> = toast) {
  toasts.close(SIGNED_OUT)
}
