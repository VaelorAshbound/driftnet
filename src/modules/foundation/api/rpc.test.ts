import { createORPCClient, isDefinedError, safe } from "@orpc/client"
import { RPCLink } from "@orpc/client/fetch"
import type { ContractRouterClient } from "@orpc/contract"
import { implement, ORPCError, os } from "@orpc/server"
import { describe, expect, expectTypeOf, test } from "vite-plus/test"
import { z } from "zod"
import { newId } from "#/lib/ids"
import { PageInput, pageSchema, toPage } from "#/lib/page"
import { captureLogs } from "#test/support/logs.ts"
import { API_ERRORS, contractBase, type ApiErrorCode } from "../contract"
import { handleWithRequestContext } from "../request-id"
import { createRpcHandler, MAX_BODY, type RpcRouter } from "./rpc"

// SPEC-foundation C0's table, written out: a code added to or changed in
// API_ERRORS without it fails here.
const STATUS: Record<ApiErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  IDEMPOTENCY_KEY_REUSED: 422,
  VALIDATION_FAILED: 422,
  RATE_LIMITED: 429,
  SESSION_NOT_FRESH: 403,
  SPEND_CAP_REACHED: 402,
  UPSTREAM_FAILED: 502,
  INTERNAL: 500,
}

const Lead = z.object({ id: z.string(), createdAt: z.date() })
const contract = {
  leads: {
    list: contractBase.input(PageInput).output(pageSchema(Lead)),
    rename: contractBase
      .input(z.object({ name: z.string().max(5), tags: z.array(z.string()) }))
      .output(z.object({ name: z.string() })),
    fail: contractBase.input(z.object({ how: z.string() })),
    score: contractBase.input(
      z.object({ scores: z.record(z.string(), z.number()) })
    ),
  },
}

const leads = [3, 2, 1].map((ms) => ({ id: newId(), createdAt: new Date(ms) }))
const server = implement(contract)

/** Each way a procedure can go wrong, by name; else: throws that code. */
const FAILURES: Record<string, () => Promise<never>> = {
  bug: () =>
    Promise.reject(
      new Error("connect failed for jane@example.com: select * from lead")
    ),
  literal: () => Promise.reject("a string"),
  "own internal": () =>
    Promise.reject(
      new ORPCError("INTERNAL", { message: "select * from lead" })
    ),
  "conflict with a cause": () =>
    Promise.reject(
      new ORPCError("CONFLICT", { cause: new Error("version 3 is stale") })
    ),
  "incomplete data": () =>
    Promise.reject(new ORPCError("RATE_LIMITED", { data: { retry: 30 } })),
  "extra data": () =>
    Promise.reject(
      new ORPCError("NOT_FOUND", { data: { email: "jane@example.com" } })
    ),
}

const router = server.router({
  leads: {
    list: server.leads.list.handler(({ input }) => {
      const from = input.cursor
        ? leads.findIndex((lead) => lead.id === input.cursor?.id) + 1
        : 0
      return toPage(leads.slice(from), input.limit)
    }),
    rename: server.leads.rename.handler(({ input }) =>
      input.name === "bad" ? ({ name: 7 } as never) : { name: input.name }
    ),
    score: server.leads.score.handler(() => undefined),
    fail: server.leads.fail.handler(async ({ input, errors }) => {
      if (input.how === "RATE_LIMITED")
        throw errors.RATE_LIMITED({ data: { retryAfterSeconds: 30 } })
      await FAILURES[input.how]?.()
      throw new ORPCError(input.how)
    }),
  },
})

const URL_BASE = "https://app.example.test/api/rpc"
const answer = createRpcHandler(router)
const handler = (request: Request) =>
  answer(request, {
    requestIp: undefined,
    db: undefined as never,
    readSession: async () => ({ cookies: [] }),
  })

/** As the Worker answers: in the request context, null when nothing matched. */
async function send(path: string, init: RequestInit = {}): Promise<Response> {
  const request = new Request(`${URL_BASE}/${path}`, {
    method: "POST",
    ...init,
  })
  return handleWithRequestContext(
    request,
    async (r) => (await handler(r)) ?? new Response(null, { status: 404 })
  )
}

const json = (input: unknown) => ({
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ json: input }),
})

const client: ContractRouterClient<typeof contract> = createORPCClient(
  new RPCLink({
    url: URL_BASE,
    fetch: async (request) =>
      (await handler(request)) ?? new Response(null, { status: 404 }),
  })
)

describe("the shared error codes (SPEC-foundation C0)", () => {
  test("the list is exactly the spec's table", () => {
    const status = Object.fromEntries(
      Object.entries(API_ERRORS).map(([code, error]) => [code, error.status])
    )
    expect(status).toEqual(STATUS)
  })

  test.each(Object.entries(STATUS))("%s answers %i", async (code, status) => {
    captureLogs()
    const response = await send("leads/fail", json({ how: code }))
    expect(response.status).toBe(status)
    expect(await response.json()).toMatchObject({
      json: { code, status, message: expect.stringMatching(/\w/) },
    })
  })

  test("the typed client gets the code and its data", async () => {
    captureLogs()
    const [error] = await safe(client.leads.fail({ how: "RATE_LIMITED" }))
    if (!isDefinedError(error) || error.code !== "RATE_LIMITED")
      throw new Error("expected the shared RATE_LIMITED")
    expect(error.data.retryAfterSeconds).toBe(30)
  })

  test("an error without the data it owes isn't passed off as typed", async () => {
    captureLogs()
    const [error] = await safe(client.leads.fail({ how: "incomplete data" }))
    expect(error).toMatchObject({ code: "RATE_LIMITED", defined: false })
  })

  test("data the table doesn't list stays on the server", async () => {
    captureLogs()
    const response = await send("leads/fail", json({ how: "extra data" }))
    expect(response.status).toBe(404)
    expect(await response.text()).not.toContain("jane")
  })
})

describe("anything else that goes wrong is INTERNAL", () => {
  test.each([
    "bug",
    "literal",
    "own internal",
    "TEAPOT",
    "INTERNAL_SERVER_ERROR",
    "toString",
  ])("%s", async (how) => {
    captureLogs()
    const response = await send("leads/fail", json({ how }))
    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({
      json: {
        defined: true,
        code: "INTERNAL",
        status: 500,
        message: "Something went wrong.",
      },
    })
  })

  test("an answer that breaks its own contract, and the log says where", async () => {
    const logs = captureLogs()
    const response = await send("leads/rename", json({ name: "bad", tags: [] }))
    expect(response.status).toBe(500)
    logs.expectLogged("foundation.rpc.failed", {
      level: "error",
      code: "INTERNAL",
      fields: ["name"],
      error: expect.objectContaining({ message: "Output validation failed" }),
    })
  })
})

describe("input that doesn't fit is VALIDATION_FAILED", () => {
  test("says which fields, and logs only their names", async () => {
    const logs = captureLogs()
    const [error] = await safe(
      client.leads.rename({ name: "Jane Smith", tags: ["a", 1 as never] })
    )
    if (!isDefinedError(error) || error.code !== "VALIDATION_FAILED")
      throw new Error("expected VALIDATION_FAILED")
    expect(error.data.issues).toEqual([
      { path: ["name"], message: expect.any(String) },
      { path: ["tags", 1], message: expect.any(String) },
    ])
    logs.expectLogged("foundation.rpc.failed", { fields: ["name", "tags.1"] })
    expect(JSON.stringify(logs.lines)).not.toContain("Jane")
  })

  test("a tampered page cursor", async () => {
    captureLogs()
    const [error] = await safe(client.leads.list({ cursor: "tampered" }))
    expect(error).toMatchObject({
      code: "VALIDATION_FAILED",
      status: 422,
      data: { issues: [{ path: ["cursor"] }] },
    })
  })

  test("thousands of wrong items don't make a huge answer", async () => {
    captureLogs()
    const tags = Array.from({ length: 5000 }, () => 1)
    const response = await send("leads/rename", json({ name: "a", tags }))
    expect(response.status).toBe(422)
    expect((await response.text()).length).toBeLessThan(10_000)
  })

  test("a huge key comes back short, and a person's name isn't logged", async () => {
    const logs = captureLogs()
    const scores = { "Jordan Sample": "x", ["k".repeat(50_000)]: "x" }
    const response = await send("leads/score", json({ scores }))
    expect(response.status).toBe(422)
    expect((await response.text()).length).toBeLessThan(2_000)
    logs.expectLogged("foundation.rpc.failed", {
      fields: ["scores.*", "scores.*"],
    })
  })

  test.each([
    ["a body that isn't JSON", { ...json(0), body: "{nope" }],
    ["a body over the limit", json({ how: "x".repeat(MAX_BODY) })],
  ])("%s", async (_, init) => {
    const logs = captureLogs()
    const response = await send("leads/fail", init)
    expect(response.status).toBe(422)
    expect(await response.json()).toMatchObject({
      json: { code: "VALIDATION_FAILED", data: { issues: [] } },
    })
    logs.expectLogged("foundation.rpc.failed", { level: "warn" })
  })
})

describe("who may call", () => {
  test.each(["cross-site", "same-site", "none"])(
    "a page elsewhere (%s) is refused before anything runs",
    async (site) => {
      const logs = captureLogs()
      const init = json({ how: "bug" })
      const headers = { ...init.headers, "sec-fetch-site": site }
      const response = await send("leads/fail", { ...init, headers })
      expect(response.status).toBe(403)
      expect(await response.json()).toMatchObject({
        json: { code: "FORBIDDEN", message: API_ERRORS.FORBIDDEN.message },
      })
      logs.expectLogged("foundation.rpc.failed", { code: "FORBIDDEN" })
    }
  )

  test("an unknown procedure is left to the API's own 404", async () => {
    const logs = captureLogs()
    const request = new Request(`${URL_BASE}/leads/nope`, { method: "POST" })
    expect(await handler(request)).toBeUndefined()
    expect(logs.lines).toEqual([])
  })
})

test("a procedure that needs what the handler doesn't give won't compile", () => {
  const needy = { me: os.$context<{ headers: Headers }>().handler(() => 1) }
  expectTypeOf(router).toExtend<RpcRouter>()
  expectTypeOf(needy).not.toExtend<RpcRouter>()
})

describe("what the log says", () => {
  test("a call: which one, how long, for which request", async () => {
    const logs = captureLogs()
    const response = await send("leads/list", json({}))
    expect(response.status).toBe(200)
    logs.expectLogged("foundation.rpc.completed", {
      level: "info",
      procedure: "leads.list",
      durationMs: expect.any(Number),
      requestId: response.headers.get("x-request-id"),
    })
  })

  test("an expected failure: the code, at warn, without its cause", async () => {
    const logs = captureLogs()
    const response = await send(
      "leads/fail",
      json({ how: "conflict with a cause" })
    )
    logs.expectLogged("foundation.rpc.failed", {
      level: "warn",
      code: "CONFLICT",
      procedure: "leads.fail",
      durationMs: expect.any(Number),
      requestId: response.headers.get("x-request-id"),
      error: undefined,
    })
  })

  test("a bug: its cause, redacted, at error", async () => {
    const logs = captureLogs()
    await send("leads/fail", json({ how: "bug" }))
    logs.expectLogged("foundation.rpc.failed", {
      level: "error",
      code: "INTERNAL",
      procedure: "leads.fail",
      error: expect.objectContaining({
        name: "Error",
        message: expect.stringContaining("connect failed for [email]"),
      }),
    })
  })

  test("a code nobody declared: which one it was", async () => {
    const logs = captureLogs()
    await send("leads/fail", json({ how: "TEAPOT" }))
    logs.expectLogged("foundation.rpc.failed", {
      code: "INTERNAL",
      error: expect.objectContaining({ message: "TEAPOT" }),
    })
  })
})

test("pages follow each other through the typed client, dates as Dates", async () => {
  captureLogs()
  const first = await client.leads.list({ limit: 2 })
  expect(first.items).toEqual(leads.slice(0, 2))
  const cursor = first.nextCursor ?? undefined
  const second = await client.leads.list({ limit: 2, cursor })
  expect(second).toEqual({ items: leads.slice(2), nextCursor: null })
})
