// The API's 404 body (SPEC-foundation C0): unknown routes (src/server/api.ts)
// and routes that must not show they exist (src/server/health.ts) answer
// exactly the same.
export const API_NOT_FOUND = {
  error: { code: "NOT_FOUND", message: "No such API route." },
} as const
