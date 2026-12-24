import { implement } from "@orpc/server"
import { foundationContract } from "../contract.ts"
import { ownerOnly, type RpcContext } from "./access.ts"

const owner = implement(foundationContract)
  .$context<RpcContext>()
  .use(ownerOnly)

/** This module's procedures (contract.ts). */
export const foundationRouter = owner.router({
  session: {
    current: owner.session.current.handler(({ context }) => context.owner),
  },
})
