// Under what else somebody is found who asked to be deleted. Only to keep them
// away: what makes two leads the same stays with `siteKey`, and a stranger who
// is refused here by mistake costs less than one who comes back.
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
  page:youtube.com/@{} page:youtube.com/c/{} page:youtube.com/user/{} profile:youtube:{}
  page:facebook.com/{} profile:facebook:{}
  page:github.com/{} profile:github:{}
  page:gitlab.com/{} profile:gitlab:{}
  page:instagram.com/{} profile:instagram:{}
  page:linkedin.com/in/{} profile:linkedin:{}
  page:producthunt.com/@{} profile:product-hunt:{}
  page:threads.com/@{} profile:threads:{}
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
export function spellingsOf(key: Key): Key[] {
  const plain = key.type === "profile" ? plainProfile(key) : key
  const written = `${plain.type}:${plain.value}`
  const others = SAME.flatMap((spellings) =>
    spellings
      .filter(
        ([before, after]) =>
          written.length > before.length + after.length &&
          written.startsWith(before) &&
          written.endsWith(after)
      )
      .flatMap(([before, after]) => {
        const name = written.slice(before.length, -after.length || undefined)
        return spellings.map((other) => keyOf(other.join(name)))
      })
  )
  return [key, plain, ...others]
}

function keyOf(written: string): Key {
  const end = written.indexOf(":")
  return {
    type: written.slice(0, end) as Key["type"],
    value: written.slice(end + 1),
  }
}

/** As most networks read it: no capitals, and no @. */
export const plainProfile = ({ type, value }: Key): Key => ({
  type,
  value: value.toLowerCase().replace(/:@/, ":"),
})

/** The deepest that a name is in any path: `/people/Larkhaven/100012345`. */
const DEEPEST = 3

/** Whose site or page a link is on, also when it leads to a part of it:
 *  `instagram.com/larkhaven/reels`, `one.example/@one`. */
export function sitesAround(website: string): SiteKey[] {
  const url = new URL(website)
  const parts = url.pathname.split("/").filter(Boolean).slice(0, DEEPEST)
  const around = [siteKey(website)]
  for (let many = parts.length; many >= 0; many--) {
    url.pathname = parts.slice(0, many).join("/")
    around.push(siteKey(url.href))
  }
  return around.filter((key) => key !== null)
}

/** Only pages: the site that an account is on isn't theirs. */
export const pagesAround = (link: string | null | undefined): SiteKey[] =>
  link ? sitesAround(link).filter(({ type }) => type === "page") : []
