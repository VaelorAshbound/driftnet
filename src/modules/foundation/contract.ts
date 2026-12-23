// Schemas the UI shares with the server (SPEC-foundation C0: no server
// imports here, it ships to the browser).
import { z } from "zod"

/** What the browser may send to POST /api/client-errors: no lead data. */
export const ClientErrorReport = z.strictObject({
  kind: z.enum(["error", "unhandledrejection", "boundary", "serviceworker"]),
  message: z.string().max(4000),
  route: z.string().max(500),
  /** The route whose screen failed, from its error card (DN-14). */
  routeId: z.string().max(500).optional(),
  source: z.string().max(1000).optional(),
  line: z.int().nonnegative().optional(),
  column: z.int().nonnegative().optional(),
  stack: z.string().max(8000).optional(),
})
export type ClientErrorReport = z.infer<typeof ClientErrorReport>
