import type { Mailer } from "#/modules/foundation"

/** For tests that send no mail. */
export const noMail: Mailer = {
  send: async () => {
    throw new Error("a mail in a test that expects none")
  },
  later: () => undefined,
}

export const tellNobody = async () => undefined
