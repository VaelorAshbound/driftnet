import { implement } from "@orpc/server"
import { foundationContract } from "../contract.ts"
import {
  isFresh,
  listDevices,
  signOutDevice,
  signOutOthers,
} from "../auth/devices.ts"
import { sharedError } from "./errors.ts"
import { ownerOnly, type RpcContext } from "./access.ts"

const owner = implement(foundationContract)
  .$context<RpcContext>()
  .use(ownerOnly)

/** This module's procedures (contract.ts). */
export const foundationRouter = owner.router({
  session: {
    current: owner.session.current.handler(({ context }) => context.owner),
    list: owner.session.list.handler(({ context }) =>
      listDevices(context.db, context.owner)
    ),
    revoke: owner.session.revoke.handler(async ({ context, input }) => ({
      revoked:
        (await signOutDevice(context.db, context.owner, input.sessionId)) > 0,
    })),
    revokeOthers: owner.session.revokeOthers.handler(async ({ context }) => {
      if (!(await isFresh(context.db, context.owner)))
        throw sharedError("SESSION_NOT_FRESH")
      return {
        revoked: await context.db.transaction((tx) =>
          signOutOthers(tx, context.owner)
        ),
      }
    }),
  },
})
