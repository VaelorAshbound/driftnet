// The ledger counts in millionths of a dollar, everything else in cents.
const MICROS_PER_CENT = 10_000
export const microsOf = (cents: number) => Math.round(cents * MICROS_PER_CENT)
/** Rounded up: a call that cost something never reads as free. */
export const centsOf = (micros: number) => Math.ceil(micros / MICROS_PER_CENT)
