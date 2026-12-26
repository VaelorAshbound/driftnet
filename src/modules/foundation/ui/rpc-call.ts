// One call to our own API from a screen (DN-19), and what a no means to the
// person in front of it, in the same words as auth-call.ts. Other modules'
// screens get it through ../client.ts.
import { createORPCClient, ORPCError } from "@orpc/client"
import { RPCLink } from "@orpc/client/fetch"
import type { AnyContractRouter, ContractRouterClient } from "@orpc/contract"
import { inTime } from "#/lib/in-time"
import type { foundationContract } from "../contract"
import type { Refused } from "./auth-call"
import { withCookie } from "./cookie-turn"
import { KEPT, kept, type NameIn } from "./kept"

/** The database may be asleep, and a mail goes out while we wait. */
const PATIENCE = 30_000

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

/**
 * The calls of one module's screens, typed by its contract:
 * `const callApi = apiOf<typeof leadsContract>("leads", ["lead/list"])`.
 * `mayKeep`: what may be read without a connection, and so is kept on the
 * device. Everything else counts as a change, and drops them.
 */
export function apiOf<C extends AnyContractRouter>(
  id: string,
  mayKeep: Iterable<NameIn<C>>
) {
  const module = { id, kept: new Set<string>(mayKeep) }
  const client: ContractRouterClient<C> = createORPCClient(
    new RPCLink({
      url: () => `${window.location.origin}/api/rpc`,
      fetch: (request, init) => kept.load(request, init, module),
    }),
    { path: [id] }
  )
  return async function callApi<T>(
    ask: (api: ContractRouterClient<C>) => Promise<T>
  ): Promise<Got<T> | Refused> {
    try {
      return {
        kind: "done",
        value: await inTime(
          withCookie(() => ask(client)),
          PATIENCE
        ),
      }
    } catch (error) {
      return refusal(error)
    }
  }
}

/** Foundation's own. */
export const callApi = apiOf<typeof foundationContract>("foundation", KEPT)
