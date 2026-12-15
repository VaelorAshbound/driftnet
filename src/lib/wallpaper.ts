// The wallpaper image body::before draws (src/styles/app.css, DN-13 T5),
// read back from the page. The theme switch waits for the other theme's
// image to decode before the crossfade's new snapshot, so the fade ends on
// the wallpaper, not on its flat --background.

/** The parts of `window` this reads (fakes in the tests). */
export interface WallpaperHost {
  document: { body: Element }
  getComputedStyle(el: Element, pseudo: string): { backgroundImage: string }
  Image: new () => { src: string; decode(): Promise<void> }
  setTimeout(handler: () => void, ms: number): unknown
}

/** The URL of the wallpaper on the page now, if it draws one. */
export function wallpaperUrl(host: WallpaperHost): string | undefined {
  const image = host.getComputedStyle(host.document.body, "::before")
  return /url\("(.+)"\)/.exec(image.backgroundImage)?.[1]
}

/**
 * Settles when the wallpaper in use is decoded, or after `within` ms,
 * whichever is first. Never rejects: a failed image shows the colour.
 */
export function wallpaperDecoded(
  host: WallpaperHost,
  within = 150
): Promise<void> {
  const url = wallpaperUrl(host)
  if (!url) return Promise.resolve()
  const image = new host.Image()
  image.src = url
  return Promise.race([
    image.decode().catch(() => {}),
    new Promise<void>((done) => host.setTimeout(done, within)),
  ])
}
