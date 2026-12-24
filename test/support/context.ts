import type { Mailer, RpcContext } from "#/modules/foundation"

/** For tests that send no mail. */
export const noMail: Mailer = {
  send: async () => {
    throw new Error("a mail in a test that expects none")
  },
  later: () => undefined,
}

/** What a call brings, when the test is about something else. */
export const callOf = (more: Partial<RpcContext> = {}): RpcContext => ({
  requestIp: undefined,
  db: undefined as never,
  readSession: async () => ({ cookies: [] }),
  mailer: noMail,
  origin: "https://app.example.com",
  secret: undefined,
  mayTry: async () => true,
  ...more,
})

export const tellNobody = async () => undefined
