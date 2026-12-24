export class TooLate extends Error {
  override message = "too late"
}

/**
 * The same promise, but one that hangs fails after ten seconds: a server
 * that takes a request and never answers is no better than no connection.
 */
export function inTime<T>(work: Promise<T>, within = 10_000): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TooLate()), within)
  })
  return Promise.race([work, late]).finally(() => clearTimeout(timer))
}
