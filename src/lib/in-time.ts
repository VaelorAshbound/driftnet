const WITHIN = 10_000

/**
 * The same promise, but one that hangs fails after ten seconds: a server
 * that takes a request and never answers is no better than no connection.
 */
export function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no answer in time")), WITHIN)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}
