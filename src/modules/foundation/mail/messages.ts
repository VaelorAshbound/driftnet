// Every mail Driftnet sends its owner (DN-19), in words. How one looks is
// render.tsx. No mail holds a code, a password or anything about a lead.

export type Mail = {
  /** Its name in the log. */
  template: string
  subject: string
  lines: readonly string[]
  action?: { label: string; link: string }
  /** Once an hour at most, however often it happens. */
  hourly?: true
}

const NOT_YOU =
  "Wasn't you? Open Driftnet, go to More, Sign-in and devices, sign out all other devices and change your password."

/** Something about the account changed: the owner should know at once. */
const notice = (template: string, subject: string, happened: string): Mail => ({
  template,
  subject,
  lines: [happened, NOT_YOU],
})

export const MAILS = {
  resetPassword: ({ link }: { link: string }): Mail => ({
    template: "reset-password",
    subject: "Set a new password for Driftnet",
    lines: [
      "Somebody asked for a new password for Driftnet.",
      "This link works once, for 1 hour. You need your authenticator app to sign in afterwards.",
      "Wasn't you? Then do nothing: your password stays as it is.",
    ],
    action: { label: "Set a new password", link },
  }),

  approveEmail: ({
    link,
    newEmail,
  }: {
    link: string
    newEmail: string
  }): Mail => ({
    template: "approve-email",
    subject: "Change your email for Driftnet?",
    lines: [
      `Somebody signed in to Driftnet wants to change your email to ${newEmail}.`,
      "Say yes with the button within 1 hour. Then a second link goes to the new address.",
      NOT_YOU,
    ],
    action: { label: "Yes, change it", link },
  }),

  confirmEmail: ({ link }: { link: string }): Mail => ({
    template: "confirm-email",
    subject: "Confirm your new email for Driftnet",
    lines: [
      "This address becomes your email for Driftnet once you confirm it, within 1 hour.",
      "Don't know Driftnet? Then do nothing.",
    ],
    action: { label: "Confirm this address", link },
  }),

  passwordChanged: () =>
    notice(
      "password-changed",
      "Your Driftnet password was changed",
      "Your Driftnet password was just changed."
    ),
  passkeyAdded: () =>
    notice(
      "passkey-added",
      "A passkey was added to Driftnet",
      "A new passkey was just added. It signs in to Driftnet without your password."
    ),
  passkeyRemoved: () =>
    notice(
      "passkey-removed",
      "A passkey was removed from Driftnet",
      "One of your passkeys was just removed."
    ),
  codesChanged: () =>
    notice(
      "backup-codes-changed",
      "New backup codes for Driftnet",
      "New backup codes were just made. The old ones don't work any more."
    ),
  /** To the old address: the last it gets. */
  emailChanged: () =>
    notice(
      "email-changed",
      "Your email for Driftnet was changed",
      "Your email for Driftnet was just changed. This address gets no more mail about it."
    ),
  wrongCode: (): Mail => ({
    ...notice(
      "wrong-code",
      "Somebody knows your Driftnet password",
      "Somebody typed your right password and then a wrong code. They didn't get in. If you mistyped the code yourself, all is well."
    ),
    hourly: true,
  }),
}

/** The mails that need nothing but the owner's address. */
export type Notice =
  | "passwordChanged"
  | "passkeyAdded"
  | "passkeyRemoved"
  | "codesChanged"
  | "wrongCode"
