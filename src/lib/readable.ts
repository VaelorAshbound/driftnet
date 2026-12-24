/** Something a reader sees, and no half of a character (`Cs`): Postgres
 *  refuses those in JSON. */
export const isReadable = (text: string) =>
  !/\p{Cs}/u.test(text) && /[\p{L}\p{N}\p{P}\p{S}]/u.test(text)
