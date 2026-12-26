// An app and a database of a test file's own (DN-19): for what would sign the
// owner out everywhere, or change their password under every other test.
import { spawn, type ChildProcess } from "node:child_process"
import { once } from "node:events"
import { mkdirSync, openSync, rmSync } from "node:fs"
import { test as base, expect } from "@playwright/test"
import { caughtMail } from "../../scripts/lib/mail-catcher"
import { owner, rightCode } from "./owner"

type OwnApp = {
  origin: string
  owner: ReturnType<typeof owner>
  rightCode: () => Promise<string>
  /** A browser the owner is signed in on, for `storageState`. */
  signedIn: string
  /** The link in the next mail with this subject. */
  linkIn: (subject: string, to?: string) => Promise<string>
}

/** With all it started: they outlive a server that ended by itself, and
 *  would keep the port. */
async function stop(server: ChildProcess) {
  if (!server.pid) return
  const runs = server.exitCode === null && server.signalCode === null
  const ended = runs ? once(server, "exit") : undefined
  try {
    process.kill(-server.pid, "SIGTERM")
  } catch (error) {
    // Nobody left in the group.
    if ((error as NodeJS.ErrnoException).code !== "ESRCH") throw error
  }
  await ended
}

type Mine = {
  app: OwnApp
  hasFailedRun: boolean
  signsOthersOut: boolean
  leadsOf: string
}

export const test = base.extend<object, Mine>({
  // Another worker, so another app, for the files that want one.
  hasFailedRun: [false, { option: true, scope: "worker" }],
  // The same, for a file after which `signedIn` isn't any more: the next one
  // on its app would wait on the sign-in page (DN-56).
  signsOthersOut: [false, { option: true, scope: "worker" }],
  // The same, for a file that adds leads, by its name: the next one would
  // find them in its list (DN-70).
  leadsOf: ["", { option: true, scope: "worker" }],
  app: [
    async ({ playwright, hasFailedRun }, use, { parallelIndex }) => {
      const port = String(4330 + parallelIndex)
      const folder = `.e2e/own-${port}`
      rmSync(folder, { recursive: true, force: true })
      mkdirSync(folder, { recursive: true })
      const origin = `http://localhost:${port}`
      const visitor = await playwright.request.newContext({ baseURL: origin })
      const answers = () =>
        visitor.get("/api/health").then(
          (answer) => answer.ok(),
          () => false
        )
      // One left over from another run would answer in its place.
      expect(await answers(), `${origin} is free`).toBe(false)
      const log = openSync(`${folder}/server.log`, "w")
      const server = spawn("node", ["scripts/e2e-server.ts", port], {
        stdio: ["ignore", log, log],
        env: {
          ...process.env,
          E2E_DIR: folder,
          ...(hasFailedRun && { E2E_FAILED_RUN: "yes" }),
        },
        // A group of its own: Vite and workerd have to go with it.
        detached: true,
      })
      const read = new Set<number>()
      try {
        await expect
          .poll(answers, {
            timeout: 50_000,
            message: `the app of ${folder}/server.log answers`,
          })
          .toBe(true)
        await use({
          origin,
          owner: owner(folder),
          rightCode: () => rightCode(folder),
          signedIn: `${folder}/browser.json`,
          async linkIn(subject, to) {
            let link = ""
            await expect
              .poll(
                () => {
                  const mails = caughtMail(`${folder}/mails`)
                  const at = mails.findIndex(
                    (mail, i) =>
                      !read.has(i) &&
                      mail.subject === subject &&
                      (!to || mail.to.includes(to))
                  )
                  link = /https?:\/\/\S+/.exec(mails[at]?.text ?? "")?.[0] ?? ""
                  if (link) read.add(at)
                  return link
                },
                { message: `a mail "${subject}" with a link` }
              )
              .not.toBe("")
            return link
          },
        })
      } finally {
        await visitor.dispose()
        await stop(server)
      }
    },
    { scope: "worker", timeout: 60_000 },
  ],
})
