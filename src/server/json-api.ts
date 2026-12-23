// Small pieces every JSON route under /api/* shares.

import type { ApiErrorCode } from "#/modules/foundation/contract"

/** The API's error body (SPEC-foundation C0). */
export const apiError = (code: ApiErrorCode, message: string) => ({
  error: { code, message },
})

/** `application/json` itself, any case, with or without parameters. */
export const isJson = (type: string | undefined) =>
  type?.split(";")[0]?.trim().toLowerCase() === "application/json"
