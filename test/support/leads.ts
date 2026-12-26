import type { Added } from "#/modules/leads/contract"

/** An entry by hand that was taken: with its lead. */
export async function taken(answer: Promise<Added>) {
  const added = await answer
  if (added.result === "deleted-on-request") throw new Error(added.result)
  return added
}
