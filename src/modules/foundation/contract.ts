// Schemas the UI shares with the server (SPEC-foundation C0: no server
// imports here, it ships to the browser).
import { oc, type ErrorMap } from "@orpc/contract"
import { z } from "zod"

/** Every error code the API answers with, its HTTP status and a default text
 *  (SPEC-foundation C0). `data` is the only extra that reaches the client. */
export const API_ERRORS = {
  UNAUTHORIZED: { status: 401, message: "Sign in first." },
  FORBIDDEN: { status: 403, message: "This isn't allowed." },
  NOT_FOUND: { status: 404, message: "There is nothing here." },
  CONFLICT: { status: 409, message: "It changed in the meantime." },
  IDEMPOTENCY_KEY_REUSED: {
    status: 422,
    message: "This key was already used for something else.",
  },
  VALIDATION_FAILED: {
    status: 422,
    message: "Some of this doesn't fit.",
    data: z.object({
      issues: z.array(
        z.object({
          path: z.array(z.union([z.string(), z.number()])).default([]),
          message: z.string(),
        })
      ),
    }),
  },
  RATE_LIMITED: {
    status: 429,
    message: "Too many tries. Wait a moment.",
    data: z.object({ retryAfterSeconds: z.int().positive() }),
  },
  SPEND_CAP_REACHED: {
    status: 402,
    message: "This month's budget is used up.",
  },
  UPSTREAM_FAILED: { status: 502, message: "Another service failed." },
  INTERNAL: { status: 500, message: "Something went wrong." },
} as const satisfies ErrorMap
export type ApiErrorCode = keyof typeof API_ERRORS

/** Every module's contract is built from this, so each procedure's caller
 *  knows the shared errors: `contractBase.input(…).output(…)`. */
export const contractBase = oc.errors(API_ERRORS)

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
