/** Hands the browser a text to save. By a link that is gone at once: a
 *  `data:` one would stay in the list of downloads, text and all. */
export function saveFile(name: string, text: string) {
  const href = URL.createObjectURL(new Blob([text], { type: "text/plain" }))
  Object.assign(document.createElement("a"), { href, download: name }).click()
  // Not before the browser has begun to read it.
  setTimeout(() => URL.revokeObjectURL(href), 60_000)
}
