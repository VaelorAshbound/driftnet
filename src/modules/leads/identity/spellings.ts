// Under what else somebody is found who asked to be deleted. Only to keep them
// away: what makes two leads the same stays with `siteKey`. It costs that a
// site that asked keeps its members' pages out too, also when the owner adds
// one by hand (SPEC-leads, "What stays behind").
import type { LeadKey } from "./keys.ts"
import { type SiteKey, siteKey } from "./website.ts"

type Key = Pick<LeadKey, "type" | "value">

/** In a line is one account, `{}` is its name: as `type:value` of a key. */
const SAME = `
  domain:{} page:bsky.app/profile/{} profile:bluesky:{}
  domain:{}.medium.com page:medium.com/@{} profile:medium:{}
  domain:{}.substack.com page:substack.com/@{} profile:substack:{}
  domain:{}.tumblr.com page:tumblr.com/{} profile:tumblr:{}
  page:reddit.com/u/{} page:reddit.com/user/{} profile:reddit:{}
  page:youtube.com/@{} page:youtube.com/c/{} page:youtube.com/user/{} page:youtube.com/channel/{} profile:youtube:{}
  page:facebook.com/{} profile:facebook:{}
  domain:{}.github.io page:github.com/{} profile:github:{}
  domain:{}.gitlab.io page:gitlab.com/{} profile:gitlab:{}
  page:instagram.com/{} profile:instagram:{}
  page:linkedin.com/in/{} profile:linkedin:{}
  page:producthunt.com/@{} profile:product-hunt:{}
  page:threads.com/@{} profile:threads:{}
  page:t.me/{} profile:telegram:{}
  page:tiktok.com/@{} profile:tiktok:{}
  page:x.com/{} profile:x:{} profile:twitter:{}`
  .trim()
  .split("\n")
  .map((line) =>
    line
      .trim()
      .split(" ")
      .map((spelling) => spelling.split("{}") as [string, string])
  )

/** This one first, then the others. */
export const spellingsOf = (key: Key): Key[] =>
  [key, plainOf(key)].flatMap((one) => [one, ...othersOf(one)])

function othersOf({ type, value }: Key): Key[] {
  const written = `${type}:${value}`
  return SAME.flatMap((spellings) =>
    spellings
      .filter(
        ([before, after]) =>
          written.length > before.length + after.length &&
          written.startsWith(before) &&
          written.endsWith(after)
      )
      .flatMap(([before, after]) => {
        const name = written.slice(before.length, written.length - after.length)
        return spellings.map((other) => keyOf(other.join(name)))
      })
  )
}

function keyOf(written: string): Key {
  const end = written.indexOf(":")
  return {
    type: written.slice(0, end) as Key["type"],
    value: written.slice(end + 1),
  }
}

/** An account as most networks read it: no capitals, and no @. An address as
 *  the mail arrives: without a tag, and at Gmail without dots. */
export function plainOf({ type, value }: Key): Key {
  if (type === "profile")
    return { type, value: value.toLowerCase().replace(/:@/, ":") }
  if (type !== "email") return { type, value }
  const at = value.lastIndexOf("@")
  const [name, host] = [value.slice(0, at), value.slice(at + 1)]
  const plain = name.replace(/(?<=[^+])\+.*$/, "")
  return /^(?:gmail|googlemail)\.com$/.test(host)
    ? { type, value: `${plain.replaceAll(".", "")}@gmail.com` }
    : { type, value: `${plain}@${host}` }
}

/** The site itself, and as deep in a path as any name is:
 *  `/pages/category/Bakery/Larkhaven-100012345`. */
const DEPTHS = [0, 1, 2, 3, 4]

/** What can come before a name that is the same without it. */
const IN_FRONT =
  /^(?:add|blog\/view|blog|orgs|s|stories|web|[a-z]{2}-[a-z]{2})\//i

/** What is left of a link that was cut, and is nobody's name: a folder of
 *  `vimeo.com/album/111`, a language of `patreon.com/en-US/larkhaven`. */
const FOLDER = /^(?:album|ar|web|[a-z]{2}(?:-[a-z]{2})?)$/i

/** `l%61rk` is `lark`. A slash in code isn't one, so only what a name has. */
const plainPath = (path: string) =>
  path.replace(/%[\da-f]{2}/gi, (code) => {
    const letter = String.fromCharCode(Number.parseInt(code.slice(1), 16))
    return /[\w.~@-]/.test(letter) ? letter : code
  })

/** The whole path, and what is left when its end is cut off. */
function cuts(path: string): string[] {
  const all = path.split("/").filter(Boolean)
  const cut = DEPTHS.filter((many) => many < all.length)
    .map((many) => all.slice(0, many))
    .filter((parts) => !FOLDER.test(parts.at(-1) ?? ""))
  return [all, ...cut].map((parts) => parts.join("/"))
}

/** Whose site or page a link is on, also when it leads to a part of it:
 *  `instagram.com/larkhaven/reels`, `one.example/@one`. */
export function sitesAround(website: string): SiteKey[] {
  const url = new URL(website)
  const path = plainPath(url.pathname).replace(/^\/+/, "")
  const around = [path, path.replace(IN_FRONT, "")].flatMap(cuts).map((cut) => {
    url.pathname = cut
    return siteKey(url.href)
  })
  return [siteKey(website), ...around].filter((key) => key !== null)
}

/** Only pages: the site that an account is on isn't theirs. */
export const pagesAround = (link: string | null | undefined): SiteKey[] =>
  link ? sitesAround(link).filter(({ type }) => type === "page") : []
