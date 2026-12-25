// Sites where many have a page of their own. Without this list every business
// on Facebook would be one lead. When a link doesn't say whose page it is, it
// recognises nobody: a missed join costs one tap, a wrong one mixes strangers.

/** Whose page it is, or null. `parts` is the path, without empty parts. */
type Account = (parts: readonly string[], url: URL) => string | null
type Platform = { name: string; account: Account }

/** Sites that give each customer a subdomain, and that the Public Suffix List
 *  doesn't know (7.6.10 of tldts): `larkhaven.weebly.com` is a domain of its
 *  own, as `larkhaven.myshopify.com` is by the list. */
export const BUILDERS = [
  "acuityscheduling.com",
  "angelfire.com",
  "as.me",
  "b12sites.com",
  "bamboohr.com",
  "bandcamp.com",
  "bigcartel.com",
  "breezy.hr",
  "business.site",
  "canva.site",
  "clickfunnels.com",
  "company.site",
  "constantcontactsites.com",
  "durable.co",
  "ecwid.com",
  "edan.io",
  "glitch.me",
  "glossgenius.com",
  "godaddysites.com",
  "gumroad.com",
  "homestead.com",
  "hostingersite.com",
  "hs-sites.com",
  "hubspotpagebuilder.com",
  "itch.io",
  "jimdofree.com",
  "jimdosite.com",
  "livejournal.com",
  "medium.com",
  "menufy.com",
  "multiscreensite.com",
  "mykajabi.com",
  "mystrikingly.com",
  "podia.com",
  "poynt.site",
  "recruitee.com",
  "setmore.com",
  "simplybook.me",
  "site123.me",
  "squarespace.com",
  "strikingly.com",
  "substack.com",
  "super.site",
  "teachable.com",
  "teamtailor.com",
  "thinkific.com",
  "toast.site",
  "tripod.com",
  "tumblr.com",
  "typeform.com",
  "typepad.com",
  "ueniweb.com",
  "webador.com",
  "webnode.page",
  "weebly.com",
  "wordpress.com",
  "zyrosite.com",
]

/** Parts of a path that are never somebody's name, on any of them. One letter
 *  isn't either: `calendly.com/d/…`, `t.me/s/…`. */
const NOBODY = new Set(
  `about accounts add ads app apps blog bookmarks business categories
  category checkpoint collections compose contact dashboard datasets
  dialog direct directory discover docs embed enterprise events explore
  features feed friends gallery games gaming gigs groups hashtag help home
  intent invite jobs joinchat legal live login marketplace media memories
  messages models notes notifications oneclick-ui orgs papers permalink
  photo photos pin places plugins policies post posts pricing privacy
  public recover reel reels reviews search settings share share_channel
  sharer shop shots signin signup spaces sponsors status store stories
  story tag tagged tags team terms topics tos trending tv user users video
  videos view watch`.split(/\s+/)
)

const named = (part: string | undefined): string | null => {
  const name = part?.toLowerCase().replace(/^@/, "")
  if (!name || name.length === 1 || NOBODY.has(name)) return null
  return /^\+|\.(?:php|html?)$/.test(name) ? null : name
}

/** `linktr.ee/larkhaven` */
const first: Account = ([part]) => named(part)

/** `social.example/@larkhaven`; without the sign it is another page. */
const at: Account = ([part]) =>
  part && /^@./.test(part) ? part.toLowerCase() : null

/** `linkedin.com/company/larkhaven`: a company and a person can share a name. */
const under =
  (...folders: string[]): Account =>
  ([folder = "", part]) => {
    const [kind, name] = [folder.toLowerCase(), named(part)]
    return name && folders.includes(kind) ? `${kind}/${name}` : null
  }

const either =
  (...rules: Account[]): Account =>
  (parts, url) => {
    for (const rule of rules) {
      const account = rule(parts, url)
      if (account) return account
    }
    return null
  }

const nobodys: Account = () => null

/** Pages without a name have a number, written in four ways. */
const facebook: Account = (parts, url) => {
  const [head = "", ...rest] = parts
  const folder = head.toLowerCase()
  if (folder === "profile.php") {
    return /^\d+$/.exec(url.searchParams.get("id") ?? "")?.[0] ?? null
  }
  if (folder === "pg") return named(rest[0])
  if (["pages", "people", "p"].includes(folder)) {
    return /(?:^|-)(\d{9,})$/.exec(rest.at(-1) ?? "")?.[1] ?? null
  }
  return /-(\d{9,})$/.exec(head)?.[1] ?? named(head)
}

/** Capitals count in a channel's id: two of them are two channels. */
const youtube: Account = (parts, url) =>
  parts[0] === "channel" && parts[1]
    ? `channel/${parts[1]}`
    : either(at, under("c", "user"))(parts, url)

/** `snapchat.com/add/larkhaven` and `snapchat.com/@larkhaven` */
const snapchat: Account = ([head, name]) => named(head === "add" ? name : head)

/** `etsy.com/ca/shop/larkhaven` and `larkhaven.etsy.com` */
const etsy: Account = (parts, url) => {
  const shop = parts.indexOf("shop")
  if (shop >= 0) return named(parts[shop + 1])
  const [host] = url.hostname.split(".etsy.com")
  return host && !["etsy.com", "www"].includes(host) ? host : null
}

const apple: Account = (parts) =>
  parts.find((part) => /^id\d+$/.test(part)) ?? null

const google: Account = (parts, url) => {
  if (url.hostname === "sites.google.com")
    return under("view", "site")(parts, url)
  if (url.hostname !== "play.google.com") return null
  const app = url.searchParams.get("id")
  return parts.at(-1) === "details" && app ? `app/${app}` : null
}

const RULES: [Account, string][] = [
  [facebook, "facebook.com"],
  [youtube, "youtube.com"],
  [etsy, "etsy.com"],
  [apple, "apple.com"],
  [google, "google.com"],
  [under("company", "in", "school", "showcase"), "linkedin.com"],
  [under("profile"), "bsky.app"],
  [under("biz"), "yelp.com"],
  [under("user", "u"), "reddit.com"],
  [under("company"), "wellfound.com"],
  [under("companies"), "ycombinator.com himalayas.app"],
  [under("organization", "person"), "crunchbase.com"],
  [either(at, under("products")), "producthunt.com"],
  [snapchat, "snapchat.com"],
  [at, "tiktok.com threads.com medium.com substack.com"],
  [
    first,
    `instagram.com x.com pinterest.com github.com gitlab.com bitbucket.org
    huggingface.co t.me wa.me twitch.tv vimeo.com soundcloud.com
    behance.net dribbble.com patreon.com ko-fi.com buymeacoffee.com
    linktr.ee beacons.ai bio.link bio.site lnk.bio linkin.bio taplink.cc
    allmylinks.com solo.to campsite.bio msha.ke hoo.be about.me heylink.me
    direct.me stan.store milkshake.app g.page calendly.com cal.com vagaro.com
    fiverr.com tumblr.com lever.co greenhouse.io ashbyhq.com workable.com
    smartrecruiters.com`,
  ],
  // Shops, bookings, maps, lists, files, and links that hide where they go.
  [
    nobodys,
    `a.co airbnb.ca airbnb.com airtable.com amazon.ca amazon.com amzn.to
    angi.com bbb.org bit.ly booking.com booksy.com buff.ly chownow.com
    clover.com craigslist.org cutt.ly discord.com discord.gg doordash.com
    dropbox.com dub.sh ebay.ca ebay.com eventbrite.ca eventbrite.com
    expedia.com foursquare.com fresha.com gofundme.com goo.gl grubhub.com
    homeadvisor.com houzz.com indeed.com instacart.com is.gd jobicy.com
    kickstarter.com lnkd.in meetup.com mindbodyonline.com nextdoor.com
    notion.so opentable.ca opentable.com order.online ow.ly rb.gy realtor.ca
    realtor.com rebrand.ly remoteok.com remotejobs.org shopify.com shorturl.at
    skipthedishes.com squareup.com styleseat.com t.co thumbtack.com tiny.cc
    tinyurl.com toasttab.com trib.al tripadvisor.ca tripadvisor.com
    ubereats.com upwork.com weworkremotely.com whatsapp.com wix.com
    yellowpages.ca yellowpages.com youtu.be zillow.com zomato.com`,
  ],
]

/** The same network under another address. */
const ALSO: Record<string, string> = {
  "fb.com": "facebook.com",
  "fb.me": "facebook.com",
  "m.me": "facebook.com",
  "messenger.com": "facebook.com",
  "pinterest.ca": "pinterest.com",
  "pinterest.co.uk": "pinterest.com",
  "telegram.me": "t.me",
  "threads.net": "threads.com",
  "twitter.com": "x.com",
  "yelp.ca": "yelp.com",
}

const PLATFORMS = new Map<string, Platform>(
  RULES.flatMap(([account, names]) =>
    names.split(/\s+/).map((name) => [name, { name, account }] as const)
  )
)

export const platformOf = (domain: string): Platform | undefined =>
  PLATFORMS.get(ALSO[domain] ?? domain)
