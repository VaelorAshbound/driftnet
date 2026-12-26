import { parse } from "tldts"
import {
  BUILDERS,
  isBuildersOwn,
  isMailService,
  isPlaceholder,
  platformOf,
} from "./platforms.ts"

const MAX_URL = 2048

const LIST = { allowPrivateDomains: true, extraSuffixes: { private: BUILDERS } }

/** What somebody registered: `larkhaven.co.uk`, `larkhaven.myshopify.com`.
 *  Null for a number, one word, or an ending by itself. */
export function registrable(host: string): string | null {
  const { domain } = parse(host.replace(/^www\./, ""), LIST)
  // "n.a." isn't a website: no ending has one letter.
  return domain && /\.[^.]{2,}$/.test(domain) ? domain : null
}

/** An http(s) link, or null. One with a name or a password in it isn't kept. */
export function linkOf(text: string): string | null {
  const url = URL.parse(text.trim())
  if (!url || !/^https?:$/.test(url.protocol)) return null
  if (url.username || url.password) return null
  return url.href.length <= MAX_URL ? url.href : null
}

/** What a person or a source calls a website, as a link, or null. */
export function websiteOf(text: string): string | null {
  const typed = text.trim()
  const link = linkOf(/^https?:/i.test(typed) ? typed : `https://${typed}`)
  if (!link) return null
  const host = hostOf(link)
  return registrable(host) || platformOf(host) ? link : null
}

const hostOf = (link: string) =>
  new URL(link).hostname.replace(/\.$/, "").replace(/^www\./, "")

export type SiteKey = { type: "domain" | "page"; value: string }

const page = (name: string, account: string): SiteKey => ({
  type: "page",
  value: `${name}/${account}`,
})

/** What a site has under `/users/` for everybody. */
const NO_MEMBER = new Set(
  `account auth cart confirm confirmation dashboard edit forgot
  forgot-password forgot_password login logout me new orders password register
  reset reset-password reset_password settings sign-in sign-out sign-up
  sign_in sign_out sign_up signin signout signup unlock`.split(/\s+/)
)
/** What can stand before the name there: `/user/show/one`, `/user/view/id/1`. */
const BEFORE_NAME = new Set(
  "detail details id info profile show view".split(" ")
)

/** On a site that isn't on our list: `/users/one`, `/user/one` and `/u/one`
 *  are its member `@one`. */
function memberOf(parts: readonly string[]): string | null {
  const [folder = "", ...rest] = parts.map((part) => part.toLowerCase())
  if (!/^(?:u|users?)$/.test(folder)) return null
  const named = rest.find((part) => !BEFORE_NAME.has(part)) ?? ""
  const name = named.replace(/^@/, "")
  // `/u/0/` is which of one's own accounts is open.
  const isNobodys =
    NO_MEMBER.has(name) ||
    /\.(?:aspx?|cfm|cgi|html?|jsp|php)$/.test(name) ||
    (folder === "u" && /^\d$/.test(name))
  return name && !isNobodys ? `@${name}` : null
}

/** What a website is recognised by. Null when many share it and the link
 *  doesn't say whose page it is.
 *
 *  Whoever was deleted is known by a hash of this (forget/): spelled another
 *  way, they aren't recognised any more, and nobody can look them up. So what
 *  it says for a link that had an answer stays as it is. */
export function siteKey(website: string): SiteKey | null {
  const url = new URL(website)
  const host = hostOf(website)
  // A builder's own address has no owner, but can have pages: medium.com/@…
  const domain = registrable(host) ?? host
  const parts = url.pathname
    .replace(/%40/g, "@")
    .replace(/%7e/gi, "~")
    .split("/")
    .filter(Boolean)
  const platform = platformOf(domain)
  if (platform) {
    const account = platform.account(parts, url)
    return account ? page(platform.name, account) : null
  }
  // A network that isn't on our list, or the people of a university.
  const [head = ""] = parts
  if (/^[@~]/.test(head)) {
    return head.length > 1 ? page(host, head.toLowerCase()) : null
  }
  if (isPlaceholder(domain) || isMailService(domain) || isShared(domain))
    return null
  const member = memberOf(parts)
  if (member) return page(host, member)
  return { type: "domain", value: domain }
}

/** An account's own page, when its link leads to one that we know. */
export function pageOf(url: string | null | undefined): SiteKey | null {
  const key = url ? siteKey(url) : null
  return key?.type === "page" ? key : null
}

/** `app.acuityscheduling.com` belongs to no customer. */
function isShared(domain: string): boolean {
  const { isPrivate, domainWithoutSuffix } = parse(domain, LIST)
  return isPrivate === true && isBuildersOwn(domainWithoutSuffix ?? "")
}
