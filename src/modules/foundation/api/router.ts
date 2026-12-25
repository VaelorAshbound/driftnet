import { implement } from "@orpc/server"
import { foundationContract, type OwnerSession } from "../contract.ts"
import { saveCap } from "../ai-spend/caps.ts"
import { readSpend } from "../ai-spend/summary.ts"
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
import type { JobRunId } from "../jobs/define.ts"
import {
  dismissRun,
  listRuns,
  readOverview,
  readRun,
  retryRun,
} from "../jobs/owner.ts"
import { readLegalName, saveLegalName } from "../legal.ts"
import { readPush, sendTest, setRemoved, subscribe } from "../push/devices.ts"
import { savePreferences } from "../push/preferences.ts"
import { readAllSettings, saveSettings } from "../settings/settings.ts"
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

const jobsOf = ({ db, jobs }: RpcContext) => ({ db, ...jobs })

/** Why a failed run that was asked for isn't there. */
async function noSuchRun(context: RpcContext, runId: JobRunId) {
  const run = await readRun(jobsOf(context), runId)
  return sharedError(run ? "CONFLICT" : "NOT_FOUND")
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
  jobs: {
    overview: owner.jobs.overview.handler(({ context }) =>
      readOverview(jobsOf(context))
    ),
    list: owner.jobs.list.handler(({ context, input }) =>
      listRuns(jobsOf(context), input)
    ),
    get: owner.jobs.get.handler(async ({ context, input }) => {
      const run = await readRun(jobsOf(context), input.runId)
      if (!run) throw sharedError("NOT_FOUND")
      return run
    }),
    retry: owner.jobs.retry.handler(async ({ context, input: { runId } }) => {
      const run = await retryRun(jobsOf(context), runId)
      if (!run) throw await noSuchRun(context, runId)
      return run
    }),
    dismiss: owner.jobs.dismiss.handler(async ({ context, input }) => {
      const { runId, isDismissed } = input
      const run = await dismissRun(jobsOf(context), runId, isDismissed)
      if (!run) throw await noSuchRun(context, runId)
      return run
    }),
  },
  settings: {
    get: owner.settings.get.handler(({ context }) =>
      readAllSettings(context.db)
    ),
    update: owner.settings.update.handler(({ context, input }) =>
      saveSettings(context.db, input)
    ),
  },
  legal: {
    get: owner.legal.get.handler(({ context }) => readLegalName(context.db)),
    update: owner.legal.update.handler(({ context, input }) =>
      saveLegalName(context.db, input)
    ),
  },
  push: {
    get: owner.push.get.handler(({ context, input }) =>
      readPush(context.db, input.endpoint)
    ),
    subscribe: owner.push.subscribe.handler(({ context, input }) =>
      subscribe(context.db, input)
    ),
    remove: owner.push.remove.handler(async ({ context, input }) => ({
      changed: await setRemoved(context.db, input.id, input.isRemoved),
    })),
    test: owner.push.test.handler(({ context, input }) =>
      sendTest(jobsOf(context), input.id)
    ),
    setMuted: owner.push.setMuted.handler(({ context, input }) =>
      savePreferences(context.db, input)
    ),
  },
  spend: {
    summary: owner.spend.summary.handler(({ context, input }) =>
      readSpend(context.db, input.month)
    ),
    setCap: owner.spend.setCap.handler(({ context, input }) =>
      saveCap(context.db, input)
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
