import {
  isProcedure,
  os,
  unlazyRouter,
  type AnyProcedure,
  type AnyRouter,
} from "@orpc/server"
import { describe, expect, test } from "vite-plus/test"
import { z } from "zod"
import {
  createRpcHandler,
  openToAll,
  ownerOnly,
  type RpcContext,
} from "#/modules/foundation"
import { createAppRouter } from "#/server/api.ts"
import { callOf } from "#test/support/context.ts"
import { captureLogs } from "#test/support/logs.ts"

// SPEC-foundation C1: every procedure says who may call it, first of all.

type Unlazied = Awaited<ReturnType<typeof unlazyRouter<AnyRouter>>>
type Definition = AnyProcedure["~orpc"]

const KINDS = new Map<unknown, string>([
  [ownerOnly, "owner"],
  [openToAll, "everyone"],
])

/** What every procedure is built from, by its path. */
const list = (router: Unlazied, path = ""): [string, Definition][] =>
  isProcedure(router)
    ? [[path, router["~orpc"]]]
    : Object.entries(router).flatMap(([key, value]) =>
        list(value, path ? `${path}.${key}` : key)
      )

/** Who the first thing a procedure does lets in. */
async function whoMayCall(router: AnyRouter) {
  const procedures = list(await unlazyRouter(router))
  return Object.fromEntries(
    procedures.map(([path, { middlewares, inputSchema, ...definition }]) => {
      const inputFirst = inputSchema && definition.inputValidationIndex === 0
      const who = inputFirst ? undefined : KINDS.get(middlewares[0])
      return [path, who ?? "nobody said"]
    })
  )
}

const base = os.$context<RpcContext>()
const appRouter = createAppRouter(() => undefined)

test("each procedure in the app is the owner's, or public on purpose", async () => {
  expect(await whoMayCall(appRouter)).toEqual({
    "foundation.account.get": "owner",
    "foundation.account.changeEmail": "owner",
    "foundation.account.cancelEmailChange": "owner",
    "foundation.account.followEmailLink": "everyone",
    "foundation.jobs.overview": "owner",
    "foundation.jobs.list": "owner",
    "foundation.jobs.get": "owner",
    "foundation.jobs.retry": "owner",
    "foundation.jobs.dismiss": "owner",
    "foundation.settings.get": "owner",
    "foundation.push.get": "owner",
    "foundation.push.subscribe": "owner",
    "foundation.push.remove": "owner",
    "foundation.push.test": "owner",
    "foundation.push.setMuted": "owner",
    "foundation.settings.update": "owner",
    "foundation.spend.summary": "owner",
    "foundation.spend.setCap": "owner",
    "foundation.legal.get": "owner",
    "foundation.legal.update": "owner",
    "foundation.session.current": "owner",
    "foundation.session.list": "owner",
    "foundation.session.revoke": "owner",
    "foundation.session.revokeOthers": "owner",
    "leads.lead.add": "owner",
    "leads.lead.alsoTheirs": "owner",
    "leads.lead.erase": "owner",
    "leads.lead.get": "owner",
    "leads.lead.list": "owner",
    "leads.lead.overview": "owner",
    "leads.lead.setStatus": "owner",
    "leads.lead.sightings": "owner",
    "leads.lead.timeline": "owner",
    "leads.lead.update": "owner",
    "leads.note.remove": "owner",
    "leads.note.save": "owner",
    "leads.same.join": "owner",
    "leads.same.refuse": "owner",
    "leads.same.takeApart": "owner",
  })
})

test("a procedure that doesn't say who may call it is found, however deep", async () => {
  const input = z.object({ name: z.string() })
  const router = {
    fine: base
      .use(ownerOnly)
      .input(input)
      .handler(() => 1),
    open: base.use(openToAll).handler(() => 1),
    deep: {
      silent: base.handler(() => 1),
      late: base
        .input(input)
        .use(ownerOnly)
        .handler(() => 1),
      lazy: os.lazy(async () => ({ default: { silent: os.handler(() => 1) } })),
    },
  }
  expect(await whoMayCall(router)).toEqual({
    fine: "owner",
    open: "everyone",
    "deep.silent": "nobody said",
    "deep.late": "nobody said",
    "deep.lazy.silent": "nobody said",
  })
})

describe("a stranger", () => {
  let ran = 0
  const answer = createRpcHandler({
    owners: base
      .use(ownerOnly)
      .input(z.object({ name: z.string() }))
      .handler(() => ++ran),
    everyones: base.use(openToAll).handler(({ context }) => context.requestIp),
  })
  const call = (path: string) =>
    answer(
      new Request(`https://app.example.com/api/rpc/${path}`, {
        method: "POST",
        body: "{}",
      }),
      callOf({
        requestIp: "203.0.113.7",
        readSession: async () => ({ cookies: ["old=; Max-Age=0"] }),
      })
    )

  test("learns nothing about an owner's procedure, not even what fits", async () => {
    captureLogs()
    const response = await call("owners")
    expect(response?.status).toBe(401)
    expect(await response?.json()).toMatchObject({
      json: { code: "UNAUTHORIZED" },
    })
    expect(response?.headers.getSetCookie()).toEqual(["old=; Max-Age=0"])
    expect(ran).toBe(0)
  })

  test("gets a public one's answer", async () => {
    captureLogs()
    const response = await call("everyones")
    expect(await response?.json()).toEqual({ json: "203.0.113.7" })
  })
})
