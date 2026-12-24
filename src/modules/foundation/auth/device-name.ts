// What the devices list calls a sign-in (DN-19): enough to tell the phone
// from the laptop. Browsers say no more than this about themselves, and some
// say they are another.

/** The first that fits: nearly all of them also say Chrome and Safari. */
const BROWSERS = [
  [/\bEdg(e|A|iOS)?\//, "Edge"],
  [/\bOPR\//, "Opera"],
  [/\bSamsungBrowser\//, "Samsung Internet"],
  [/\b(Firefox|FxiOS)\//, "Firefox"],
  [/\b(Chrome|CriOS)\//, "Chrome"],
  [/\bVersion\/.*\bSafari\//, "Safari"],
] as const

/** Android says Linux too, and an iPhone Mac OS X. */
const SYSTEMS = [
  [/\biPhone\b/, "iPhone"],
  [/\biPad\b/, "iPad"],
  [/\bAndroid\b/, "Android"],
  [/\bWindows\b/, "Windows"],
  [/\bMac OS X\b/, "macOS"],
  [/\bCrOS\b/, "ChromeOS"],
  [/\bLinux\b/, "Linux"],
] as const

const find = (list: typeof BROWSERS | typeof SYSTEMS, userAgent: string) =>
  list.find(([sign]) => sign.test(userAgent))?.[1]

export function deviceName(userAgent: string | null): string {
  const browser = find(BROWSERS, userAgent ?? "")
  const system = find(SYSTEMS, userAgent ?? "")
  if (!system) return browser ?? "An unknown device"
  return `${browser ?? "A browser"} on ${system}`
}
