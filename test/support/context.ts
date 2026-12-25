import { newId } from "#/lib/ids.ts"
import type { AiAccess, Mailer, RpcContext } from "#/modules/foundation"

/** For tests that send no mail. */
export const noMail: Mailer = {
  send: async () => {
    throw new Error("a mail in a test that expects none")
  },
  later: () => undefined,
}

/** For tests that ask no model. */
export const noAi: AiAccess = {
  model: async () => {
    throw new Error("a model in a test that expects none")
  },
  usedThisMonth: async () => {
    throw new Error("OpenRouter in a test that expects none")
  },
}

/** For tests that start none. */
export const noJobs: RpcContext["jobs"] = {
  jobs: [],
  send: async () => {
    throw new Error("a job in a test that expects none")
  },
  push: async () => {
    throw new Error("a push in a test that expects none")
  },
  ai: noAi,
}

/** What a call brings, when the test is about something else. */
export const callOf = (more: Partial<RpcContext> = {}): RpcContext => ({
  requestIp: undefined,
  db: undefined as never,
  readSession: async () => ({ cookies: [] }),
  mailer: noMail,
  jobs: noJobs,
  origin: "https://app.example.com",
  secret: undefined,
  mayTry: async () => true,
  ...more,
})

export const tellNobody = async () => undefined

/** The same, by the owner, signed in. */
export const ownersCall = (more: Partial<RpcContext> = {}): RpcContext =>
  callOf({
    readSession: async () => ({
      session: {
        ownerId: newId<"Owner">(),
        sessionId: newId<"Session">(),
        method: "passkey",
        expiresAt: new Date("2099-01-01"),
      },
      cookies: [],
    }),
    ...more,
  })
