/** Two characters for each byte. (Node's own ways to do it aren't in the
 *  browser, where uuidv7 runs too.) */
export const hex = (bytes: Uint8Array): string =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("")
