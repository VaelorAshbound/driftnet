import { implement } from "@orpc/server"
import { foundationContract, type OwnerSession } from "../contract.ts"
import { readAccount } from "../auth/account.ts"
import {
  askToChangeEmail,
  cancelEmailChange,
  followEmailLink,
} from "../auth/change-email.ts"
import {
  isFresh,
  listDevices,
  signOutDevice,
  signOutOthers,
} from "../auth/devices.ts"
import { sharedError } from "./errors.ts"
import { openToAll, ownerOnly, type RpcContext } from "./access.ts"

const anyone = implement(foundationContract)
  .$context<RpcContext>()
  .use(openToAll)
const owner = implement(foundationContract)
  .$context<RpcContext>()
  .use(ownerOnly)

type OwnersContext = RpcContext & { owner: OwnerSession }
/** For what a thief with an open laptop would do. */
async function needFresh({ db, owner }: OwnersContext) {
  if (!(await isFresh(db, owner))) throw sharedError("SESSION_NOT_FRESH")
}

/** This module's procedures (contract.ts). */
export const foundationRouter = {
  account: {
    get: owner.account.get.handler(({ context }) =>
      readAccount(context.db, context.owner, context.secret)
    ),
    changeEmail: owner.account.changeEmail.handler(
      async ({ context, input }) => {
        await needFresh(context)
        return askToChangeEmail(context, context.owner, input.newEmail)
      }
    ),
    cancelEmailChange: owner.account.cancelEmailChange.handler(({ context }) =>
      cancelEmailChange(context.db)
    ),
    followEmailLink: anyone.account.followEmailLink.handler(
      async ({ context, input }) => {
        if (!(await context.mayTry()))
          throw sharedError("RATE_LIMITED", { data: { retryAfterSeconds: 60 } })
        return followEmailLink(context, input.token)
      }
    ),
  },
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
      await needFresh(context)
      return {
        revoked: await context.db.transaction((tx) =>
          signOutOthers(tx, context.owner)
        ),
      }
    }),
  },
}
