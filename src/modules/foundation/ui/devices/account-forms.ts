// What the cards Password, Two-factor and Email do (DN-19), without their
// looks. The server's side: auth/password.ts, auth/second-step.ts and
// auth/change-email.ts.
import { saveFile } from "#/lib/save-file"
import type { Account } from "../../contract"
import { callAuth, type Refused } from "../auth-call"
import { sendForm } from "../form"
import { newPasswordProblem } from "../new-password"
import type { Got } from "../rpc-call"
import { emailProblem, NOT_AN_EMAIL } from "../sign-in/notes"
import { CLOSED, type AccountPage, type AccountState } from "./account-page"

const WRONG_PASSWORD = "That’s not your current password."

const textOf = (typed: FormData, field: string) => {
  const value = typed.get(field)
  return typeof value === "string" ? value : ""
}

async function askAuth(
  path: string,
  body: object
): Promise<Got<unknown> | Refused> {
  const answer = await callAuth(path, body)
  return "refused" in answer
    ? answer.refused
    : { kind: "done", value: answer.body }
}

export const PASSWORD = {
  title: "password-title",
  open: "change-password",
  save: "save-password",
  current: "current-password",
  new: "new-password",
  others: "sign-out-others-too",
} as const

export function passwordActions({
  act,
  openForm,
  closeForm,
  set,
  state,
  wrong,
}: AccountPage) {
  async function save(typed: FormData) {
    const currentPassword = textOf(typed, PASSWORD.current)
    const newPassword = textOf(typed, PASSWORD.new)
    const signOutOthers = typed.has(PASSWORD.others)
    const problems = wrong({
      [PASSWORD.current]: currentPassword
        ? undefined
        : "Enter your current password.",
      [PASSWORD.new]: newPasswordProblem(newPassword),
    })
    if (problems) return set(problems)
    await act(
      "password",
      PASSWORD.save,
      () =>
        askAuth("/change-password", {
          currentPassword,
          newPassword,
          signOutOthers,
        }),
      {
        done: () => ({
          ...CLOSED,
          said: {
            card: "password",
            text: signOutOthers
              ? "Password changed. Your other devices are signed out."
              : "Password changed.",
          },
          devices: signOutOthers
            ? (state().devices?.filter((one) => one.isCurrent) ?? null)
            : state().devices,
          focus: { field: PASSWORD.title },
        }),
        refused: ({ kind }) => {
          if (kind === "wrong")
            return wrong({ [PASSWORD.current]: WRONG_PASSWORD })
          if (kind !== "failed") return undefined
          return {
            said: {
              card: "password",
              text: "No answer came. Try again; if your current password is wrong now, the new one counts already.",
            },
          }
        },
      }
    )
  }
  return {
    open: () => openForm("password", PASSWORD.current),
    close: () => closeForm(PASSWORD.open),
    onSubmit: sendForm(save),
    save,
  }
}

export const CODES = {
  title: "codes-title",
  open: "new-codes",
  make: "make-codes",
  password: "codes-password",
  list: "codes-list",
} as const

/** Under this many, it is time for new ones. */
export const FEW_CODES = 4

/** New ones are on their way, or were never said to be saved. */
export const codesAtStake = ({ codes, busy }: AccountState) =>
  codes !== null || busy === CODES.make

/** The request failed while you were asked whether to leave without them:
 *  there is nothing to lose. `proceed`: only while you are asked. */
export function leaveAfterAll(
  state: AccountState,
  proceed: (() => void) | undefined
) {
  if (!codesAtStake(state)) proceed?.()
}

const codesIn = (body: unknown): string[] => {
  const { backupCodes } = { ...(body as { backupCodes?: unknown } | null) }
  return Array.isArray(backupCodes) ? backupCodes.map(String) : []
}

const codesText = (codes: string[]) =>
  `Driftnet backup codes. Each works once.\n\n${codes.join("\n")}\n`

export function codesActions({
  act,
  openForm,
  closeForm,
  set,
  state,
  wrong,
}: AccountPage) {
  const say = (text: string) => set({ said: { card: "codes", text } })

  async function make(typed: FormData) {
    const password = textOf(typed, CODES.password)
    const problems = wrong({
      [CODES.password]: password ? undefined : "Enter your password.",
    })
    if (problems) return set(problems)
    await act(
      "codes",
      CODES.make,
      () => askAuth("/two-factor/generate-backup-codes", { password }),
      {
        done: (body) => {
          const codes = codesIn(body)
          const { account } = state()
          return {
            ...CLOSED,
            codes,
            account: account && { ...account, backupCodesLeft: codes.length },
            focus: { field: CODES.list },
          }
        },
        refused: ({ kind }) => {
          if (kind === "wrong")
            return wrong({ [CODES.password]: "That’s not your password." })
          if (kind !== "failed") return undefined
          return {
            said: {
              card: "codes",
              text: "No answer came, and your old codes may have stopped working. Make new ones again.",
            },
          }
        },
      }
    )
  }

  async function copy() {
    const { codes } = state()
    if (!codes) return
    try {
      await navigator.clipboard.writeText(codesText(codes))
      if (state().codes) say("Copied. Paste them somewhere safe.")
    } catch {
      say("Copying didn’t work. Download them, or write them down.")
    }
  }

  return {
    open: () => openForm("codes", CODES.password),
    close: () => closeForm(CODES.open),
    onSubmit: sendForm(make),
    make,
    copy,
    download: () => {
      const { codes } = state()
      if (codes) saveFile("driftnet-backup-codes.txt", codesText(codes))
    },
    /** They are nowhere to be seen after this. */
    saved: () =>
      set({
        codes: null,
        said: { card: "codes", text: "Your old codes don’t work any more." },
        focus: { field: CODES.title },
      }),
  }
}

export const EMAIL = {
  title: "email-title",
  open: "change-email",
  send: "send-email-link",
  again: "send-email-again",
  cancel: "cancel-email-change",
  field: "new-email",
} as const

type Change = NonNullable<Account["emailChange"]>

/** Where a change is, and what takes it further. */
export const waitingFor = (email: string, { newEmail, waitsFor }: Change) =>
  waitsFor === "old"
    ? `To change it to ${newEmail}, open the link we sent to ${email}. After that, one goes to the new address. Each works for 1 hour.`
    : `Open the link we sent to ${newEmail}: then it changes. It works for 1 hour. Until then ${email} stays your email.`

export function emailActions({
  act,
  api,
  load,
  openForm,
  closeForm,
  set,
  state,
  wrong,
}: AccountPage) {
  const now = (emailChange: Change | null): Partial<AccountState> => {
    const { account } = state()
    return { account: account && { ...account, emailChange } }
  }

  async function ask(newEmail: string, button: string) {
    const answer = await act(
      "email",
      button,
      () => api((ours) => ours.account.changeEmail({ newEmail })),
      {
        done: () => ({
          ...CLOSED,
          ...now({ newEmail, waitsFor: "old" }),
          said: { card: "email", text: "Link sent." },
          focus: { field: EMAIL.title },
        }),
        refused: ({ kind }) =>
          kind === "wrong" && state().form === "email"
            ? wrong({ [EMAIL.field]: NOT_AN_EMAIL })
            : undefined,
      }
    )
    // A mail that didn't go out ends the change before it, too.
    if (answer) return
    await load()
    // Then its button is gone as well. Unless you are somewhere else by now.
    const { account, form, busy } = state()
    if (button === EMAIL.again && !account?.emailChange && !form && !busy)
      set({ focus: { field: EMAIL.title } })
  }

  async function send(typed: FormData) {
    // As the server keeps it.
    const newEmail = textOf(typed, EMAIL.field).trim().toLowerCase()
    const same = newEmail === state().account?.email
    const problems = wrong({
      [EMAIL.field]: same
        ? "That’s your email already."
        : emailProblem(newEmail),
    })
    if (problems) return set(problems)
    await ask(newEmail, EMAIL.send)
  }

  async function sendAgain() {
    const change = state().account?.emailChange
    if (change) await ask(change.newEmail, EMAIL.again)
  }

  async function cancel() {
    const answer = await act(
      "email",
      EMAIL.cancel,
      () => api((ours) => ours.account.cancelEmailChange()),
      {
        done: ({ cancelled }) => ({
          ...now(null),
          said: {
            card: "email",
            text: cancelled
              ? "Cancelled. The links don’t work any more."
              : "There was nothing left to cancel.",
          },
          focus: { field: EMAIL.title },
        }),
      }
    )
    // It may have changed already.
    if (answer && !answer.value.cancelled) await load()
  }

  return {
    open: () => openForm("email", EMAIL.field),
    close: () => closeForm(EMAIL.open),
    onSubmit: sendForm(send),
    send,
    sendAgain,
    cancel,
  }
}
