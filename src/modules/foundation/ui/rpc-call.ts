// One call to our own API from a screen (DN-19), and what a no means to the
// person in front of it, in the same words as auth-call.ts.
import { createORPCClient, ORPCError } from "@orpc/client"
import { RPCLink } from "@orpc/client/fetch"
import type { ContractRouterClient } from "@orpc/contract"
import { inTime } from "#/lib/in-time"
import type { foundationContract } from "../contract"
import type { Refused } from "./auth-call"
import { withCookie } from "./cookie-turn"
import { kept } from "./kept"

/** The database may be asleep, and a mail goes out while we wait. */
const PATIENCE = 30_000

type Api = { foundation: ContractRouterClient<typeof foundationContract> }

const client: Api = createORPCClient(
  new RPCLink({
    url: () => `${window.location.origin}/api/rpc`,
    fetch: (request, init) => kept.load(request, init),
  })
)

export function refusal(error: unknown): Refused {
  if (!(error instanceof ORPCError)) return { kind: "failed" }
  const { retryAfterSeconds = 60 } = {
    ...(error.data as { retryAfterSeconds?: number } | undefined),
  }
  switch (error.code) {
    case "UNAUTHORIZED":
      return { kind: "signed-out" }
    case "SESSION_NOT_FRESH":
      return { kind: "not-fresh" }
    case "VALIDATION_FAILED":
      return { kind: "wrong" }
    case "CONFLICT":
      return { kind: "conflict" }
    case "NOT_FOUND":
      return { kind: "missing" }
    case "RATE_LIMITED":
      return { kind: "limited", seconds: retryAfterSeconds }
    default:
      return { kind: "failed" }
  }
}

export type Got<T> = { kind: "done"; value: T }

export async function callApi<T>(
  ask: (api: Api["foundation"]) => Promise<T>
): Promise<Got<T> | Refused> {
  try {
    return {
      kind: "done",
      value: await inTime(
        withCookie(() => ask(client.foundation)),
        PATIENCE
      ),
    }
  } catch (error) {
    return refusal(error)
  }
}
