/** Korean fillers, Braille without a dot, a note without a head, two blank
 *  hieroglyphs, and the place of a picture: letters and signs by their kind. */
const DRAWN_AS_NOTHING =
  /\u3164|\u115F|\u1160|\uFFA0|\u2800|\u{1D159}|[\u{13441}\u{13442}]|\uFFFC/gu

/** Something a reader sees, and no half of a character (`Cs`): Postgres
 *  refuses those in JSON. */
export const isReadable = (text: string) =>
  !/\p{Cs}/u.test(text) &&
  /[\p{L}\p{N}\p{P}\p{S}]/u.test(text.replace(DRAWN_AS_NOTHING, ""))
