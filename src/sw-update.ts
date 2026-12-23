// DN-14 T6: what a waiting service worker answers a page (ADR 0002,
// "Updates"). Pages come from the network, so right after a deploy the page
// you open is new already, and only the worker behind it is old: nothing to
// tell you. src/modules/foundation/ui/update.ts asks.

type Question = {
  data: unknown
  ports: readonly { postMessage(answer: boolean): void }[]
}
type Files = readonly (string | { url: string })[]
type Worker = {
  clients: {
    matchAll(query: {
      type: "window"
      includeUncontrolled: true
    }): Promise<readonly unknown[]>
  }
  skipWaiting(): Promise<void>
}

/**
 * "Is the code this page runs yours?" The page names its entry file, whose
 * name changes with any of the app's code. If it is in this build's list,
 * and no other window is open that may need the older build's files, this
 * worker takes over at once: nobody loses anything.
 */
export async function answerPage(
  { data, ports }: Question,
  files: Files,
  worker: Worker
): Promise<void> {
  const question = data as { type?: unknown; entry?: unknown } | null
  if (question?.type !== "IS_THIS_YOURS") return
  const mine = files.some(
    (file) => (typeof file === "string" ? file : file.url) === question.entry
  )
  ports[0]?.postMessage(mine)
  if (!mine) return
  const windows = await worker.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  })
  if (windows.length === 1) void worker.skipWaiting()
}
