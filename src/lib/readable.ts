/** Korean fillers, and Braille without a dot: letters and a sign by their kind. */
const DRAWN_AS_NOTHING = /\u3164|\u115F|\u1160|\uFFA0|\u2800/gu

/** Something a reader sees, and no half of a character (`Cs`): Postgres
 *  refuses those in JSON. */
export const isReadable = (text: string) =>
  !/\p{Cs}/u.test(text) &&
  /[\p{L}\p{N}\p{P}\p{S}]/u.test(text.replace(DRAWN_AS_NOTHING, ""))
