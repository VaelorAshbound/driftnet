// What the two pages do that links in our mails lead to (DN-19), without
// their looks. The server's side: auth/password.ts, auth/change-email.ts.
import { inTime } from "#/lib/in-time"
import type { EmailLinkResult } from "../../contract"
import { attempts } from "../attempts"
import { callAuth, type Refused } from "../auth-call"
import { sendForm } from "../form"
import { newPasswordProblem } from "../new-password"

/** What a link in a mail carries behind its #: there no server, log or
 *  referrer sees it. It stays in the address until it is used: on a phone the
 *  page may load again after a visit to the password manager. */
export const link = {
  token: () => window.location.hash.slice(1),
  onChange: (changed: () => void) => {
    window.addEventListener("hashchange", changed)
    return () => window.removeEventListener("hashchange", changed)
  },
}

async function save(
  newPassword: string,
  token: string
): Promise<{ kind: "done" } | Refused> {
  const answer = await callAuth("/reset-password", { newPassword, token })
  return "refused" in answer ? answer.refused : { kind: "done" }
}

/** A new password, with the link's token. */
export function resetFlow(
  onSaved: () => void,
  /** The id of what has the focus. */
  focused: () => string | undefined = () => undefined
) {
  const flow = attempts("reset", {
    /** The focus goes to its field, each time. `aloud`: it was there already,
     *  and a screen reader says nothing when that stays. */
    problem: null as {
      text: string
      nth: number
      field: string
      aloud: boolean
    } | null,
    /** The link that no longer works: another may be opened in this tab. */
    expired: null as string | null,
  })
  async function send(typed: FormData) {
    const token = link.token()
    const field = typed.get("new-password")
    const newPassword = typeof field === "string" ? field : ""
    const text = newPasswordProblem(newPassword)
    const nth = (flow.state().problem?.nth ?? 0) + 1
    const id = "new-password"
    const aloud = focused() === id
    flow.set({ problem: text ? { text, nth, field: id, aloud } : null })
    if (text) return
    const answer = await flow.attempt(() => save(newPassword, token), {
      leaves: true,
    })
    if (answer?.kind === "done") onSaved()
    if (answer?.kind === "expired") flow.set({ expired: token })
  }
  return { ...flow, send, onSubmit: sendForm(send) }
}

/** The API's client comes at the press of the button: the page is light. */
async function follow(token: string) {
  // Gone after a deploy: only the page made anew knows the new one.
  const client = await inTime(import("../rpc-call"), 20_000).catch(() => null)
  if (!client) return { kind: "not-loaded" } satisfies Refused
  return client.callApi((api) => api.account.followEmailLink({ token }))
}

/** A yes to a new email, with the link's token. */
export function confirmFlow() {
  const flow = attempts("confirm", {
    result: null as (EmailLinkResult & { token: string }) | null,
  })
  async function send() {
    const token = link.token()
    const answer = await flow.attempt(() => follow(token))
    if (answer && "value" in answer)
      flow.set({ result: { ...answer.value, token } })
  }
  return { ...flow, send, onSubmit: sendForm(send) }
}
