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

/** `type:value`: two with the same are the same key. */
export const writtenKey = ({ type, value }: Key) => `${type}:${value}`

/** This one first, then the others, and theirs: `bsky.app/profile/lark.tumblr.com`
 *  is the site `lark.tumblr.com`, and that is `tumblr.com/lark`. */
export function spellingsOf(key: Key): Key[] {
  const found = new Map<string, Key>()
  const add = (one: Key) => {
    const written = writtenKey(one)
    if (found.has(written)) return
    found.set(written, one)
    othersOf(one).forEach(add)
  }
  add(key)
  add(plainOf(key))
  return [...found.values()]
}

function othersOf(key: Key): Key[] {
  const written = writtenKey(key)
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

/** `reply+123@…`: a job board gives everybody one of their own. */
const ROLE = /^(?:apply|contact|jobs?|no-?reply|notifications?|reply|replies)\+/

/** An account as most networks read it: no capitals, and no @. An address as
 *  the mail arrives: without a tag, and at Gmail without dots. */
export function plainOf({ type, value }: Key): Key {
  if (type === "profile")
    return { type, value: value.toLowerCase().replace(/:@/, ":") }
  if (type !== "email") return { type, value }
  if (ROLE.test(value)) return { type, value }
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
  /^(?:add|blog\/view|blog|orgs|s|stories|users|web|[a-z]{2}-[a-z]{2})\//i

/** What is left of a link that was cut, and is nobody's name: a folder of
 *  `vimeo.com/album/111`, a language of `patreon.com/en-US/larkhaven`. Some
 *  have a name of two letters, so it is only a guess. */
const FOLDER =
  /^(?:album|ar|audio|challenge|checkout|file|guide|manage|nametag|web|[a-z]{2}(?:-[a-z]{2})?)$/i

/** `l%61rk` is `lark`. A slash in code isn't one, so only what a name has. */
const plainPath = (path: string) =>
  path.replace(/%[\da-f]{2}/gi, (code) => {
    const letter = String.fromCharCode(Number.parseInt(code.slice(1), 16))
    return /[\w.~@-]/.test(letter) ? letter : code
  })

type Rewrite = [from: RegExp, to: string]

/** The same page at another address, for sure. */
const SAME_PAGE: Rewrite[] = [
  [/^open\.substack\.com\/pub\/([\w-]+)(?=\/|$)/i, "$1.substack.com"],
  [/^(t|telegram)\.me\/s\//i, "$1.me/"],
  [/^patreon\.com\/[a-z]{2}(?:-[a-z]{2})?\/cw?\//i, "patreon.com/"],
]

/** What comes first at YouTube and is no channel's name. */
const YOUTUBES_OWN =
  "c|channel|clip|embed|feed|gaming|hashtag|live|playlist|post|premium|redirect|results|shorts|t|user|v|watch"

/** Most likely the same: enough to look for who asked, not to remember. */
const LIKELY_SAME: Rewrite[] = [
  [
    new RegExp(
      `^(?:m\\.)?youtube\\.com/(?!(?:${YOUTUBES_OWN})(?:/|$))(?=[^@])`,
      "i"
    ),
    "youtube.com/@",
  ],
  [/^patreon\.com\/[a-z]{2}\//i, "patreon.com/"],
  [/^(?:m|mobile)\.(?=[^/]+\/(?:@|(?:u|users?)\/))/i, ""],
]

/** `one.example.` is `one.example`. */
function withoutDot(link: string): string {
  const url = new URL(link)
  url.hostname = url.hostname.replace(/\.$/, "")
  return url.href
}

/** What the link would be at those other addresses. */
function rewritten(link: string, rewrites: readonly Rewrite[]): string[] {
  const { hostname } = new URL(link)
  const written = `${hostname.replace(/^www\./, "")}/${pathOf(link)}`
  return rewrites
    .filter(([from]) => from.test(written))
    .map(([from, to]) => URL.parse(`https://${written.replace(from, to)}`))
    .flatMap((url) => url?.href ?? [])
}

/** The whole path, and what is left when its end is cut off. */
function cuts(path: string): string[][] {
  const all = path.split("/").filter(Boolean)
  const cut = DEPTHS.filter((many) => many < all.length)
  return [all, ...cut.map((many) => all.slice(0, many))]
}

const pathOf = (link: string) =>
  plainPath(new URL(link).pathname).replace(/^\/+/, "")

function sitesAt(link: string, paths: readonly string[][]): SiteKey[] {
  const url = new URL(link)
  const found = paths.map((parts) => {
    url.pathname = parts.join("/")
    return siteKey(url.href)
  })
  return [siteKey(link), ...found].filter((key) => key !== null)
}

/** To look for who asked: every site or page that a link could be on, also
 *  when it leads to a part of it: `instagram.com/larkhaven/reels`,
 *  `one.example/@one`. */
export function sitesAround(given: string): SiteKey[] {
  const link = withoutDot(given)
  const others = rewritten(link, [...SAME_PAGE, ...LIKELY_SAME])
  return [link, ...others].flatMap((one) => {
    const path = pathOf(one)
    return sitesAt(one, [path, path.replace(IN_FRONT, "")].flatMap(cuts))
  })
}

/** To ask the owner about: also the pages that are only a guess. */
export const likelyPagesOf = (link: string): SiteKey[] =>
  rewritten(withoutDot(link), [...SAME_PAGE, ...LIKELY_SAME])
    .flatMap(sitesAlong)
    .filter(({ type }) => type === "page")

/** To remember who asked: only pages that are theirs for sure. The site that
 *  an account is on isn't, and what is remembered is never taken back. */
export function pagesOf(given: string | null | undefined): SiteKey[] {
  if (!given) return []
  const link = withoutDot(given)
  return [
    ...sitesAlong(link).filter(({ type }) => type === "page"),
    // Also a site: `lark.substack.com` is theirs.
    ...rewritten(link, SAME_PAGE).flatMap(sitesAlong),
  ]
}

const sitesAlong = (link: string): SiteKey[] =>
  sitesAt(
    link,
    cuts(pathOf(link)).filter(
      (parts, at) => at === 0 || !FOLDER.test(parts.at(-1) ?? "")
    )
  )
