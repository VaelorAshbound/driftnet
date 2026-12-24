/** What Better Auth takes (auth/auth.ts), said before it is asked. */
export function newPasswordProblem(typed: string): string | undefined {
  if (!typed) return "Enter a new password."
  if (typed.length < 12) return "Use at least 12 characters."
  if (typed.length > 128) return "Use at most 128 characters."
  return undefined
}
