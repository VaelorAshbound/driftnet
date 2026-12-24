import { ORPCError } from "@orpc/server"
import { API_ERRORS, type ApiErrorCode } from "../contract.ts"

/** An error with the table's status, and only the data the table declares. */
export function sharedError(
  code: ApiErrorCode,
  given: { message?: string; data?: unknown; cause?: unknown } = {}
) {
  const row = API_ERRORS[code]
  const declared = "data" in row ? row.data.safeParse(given.data) : undefined
  return new ORPCError(code, {
    message: given.message ?? row.message,
    cause: given.cause,
    status: row.status,
    data: declared?.data,
    defined: declared?.success ?? true,
  })
}
