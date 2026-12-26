// What a page and the service worker say to each other about reading offline
// (DN-26, ADR 0013). The worker's side: src/sw-kept.ts. The page's:
// src/modules/foundation/ui/kept.ts.

/** On a page that came with data of its own (ADR 0017): it is never kept. */
export const HOLDS_DATA = "x-holds-data"

/** `entry`: the page's own entry file, which names its build. A worker of
 *  another build keeps nothing for it, and gives it nothing. */
export type KeptMessage =
  | { type: "KEEP_PAGES"; entry: string; paths: readonly string[] }
  /** `key`: the procedure's name, "?" and what it was asked. */
  | ({ type: "KEEP_ANSWER"; entry: string; key: string } & KeptAnswer)
  | { type: "GIVE_ANSWER"; entry: string; key: string }
  /** Those of this group of procedures: something in there was changed. */
  | { type: "DROP_ANSWERS"; group: string }
  | { type: "FORGET" }

/** `at`: when it came from our server. */
export type KeptAnswer = { body: string; at: number }

/** What KEEP_PAGES and KEEP_ANSWER answer: the name of what went wrong, or null. */
export type KeepFailure = string | null
