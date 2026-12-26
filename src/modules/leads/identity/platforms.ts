// Sites where many have a page of their own. Without this list every business
// on Facebook would be one lead. When a link doesn't say whose page it is, it
// recognises nobody: a missed join costs one tap, a wrong one mixes strangers.

/** Whose page it is, or null. `parts` is the path, without empty parts. */
type Account = (parts: readonly string[], url: URL) => string | null
type Platform = { name: string; account: Account }

/** Sites that give each customer a subdomain, and that the Public Suffix List
 *  doesn't know (7.6.10 of tldts): `larkhaven.weebly.com` is a domain of its
 *  own, as `larkhaven.myshopify.com` is by the list. */
export const BUILDERS =
  `acuityscheduling.com angelfire.com app.link applytojob.com as.me
  b12sites.com bamboohr.com bandcamp.com beehiiv.com bigcartel.com blogspot.ca
  breezy.hr bsky.social business.site canva.site cargo.site checkfront.com
  churchcenter.com ck.page clickfunnels.com clientsecure.me cloveronline.com
  company.site constantcontactsites.com dudaone.com durable.co ecwid.com
  edan.io faire.com format.com freshteam.com gamma.site getbento.com ghost.io
  glitch.me glossgenius.com godaddysites.com gumroad.com homestead.com
  hostingersite.com hs-sites.com hubspotpagebuilder.com icims.com itch.io
  janeapp.com jimdo.com jimdofree.com jimdosite.com jobs.personio.com
  jobs.personio.de kit.com kw.com livejournal.com mailchimpsites.com
  medium.com menufy.com multiscreensite.com mybigcommerce.com myfreesites.net
  mykajabi.com myportfolio.com mystrikingly.com odoo.com pinpointhq.com
  pixieset.com podia.com popmenu.com poynt.site recruitee.com setmore.com
  sharepoint.com shoplightspeed.com shopsettings.com simplybook.me site123.me
  smugmug.com squarespace.com squarespacescheduling.com strikingly.com
  substack.com super.site teachable.com teamtailor.com thinkific.com tilda.ws
  toast.site tripod.com tumblr.com typeform.com typepad.com ueniweb.com
  vpweb.com webador.com webnode.com webnode.page webs.com webstarts.com
  weebly.com wordpress.com zenfolio.com zohorecruit.com zohosites.com
  zyrosite.com`.split(/\s+/)

/** Addresses that a builder keeps for itself: `open.substack.com/pub/…`,
 *  `form.typeform.com/to/…`. All its customers share them. */
const ITS_OWN = new Set(
  `account accounts admin api app apps blog book booking bookings checkout docs
  embed form forms help jobs link login mail members my open secure static
  static1 support`.split(/\s+/)
)
export const isBuildersOwn = (name: string): boolean => ITS_OWN.has(name)

/** What a template says until somebody changes it. */
const UNCHANGED = new Set(
  `domain.com example.com example.org mysite.com mywebsite.com website.com
  yourcompany.com yourdomain.com yoursite.com yourwebsite.com`.split(/\s+/)
)
export const isPlaceholder = (domain: string): boolean => UNCHANGED.has(domain)

/** Where many have their mail. Somebody who gives it as their website would be
 *  one lead with all the others who do, and, asking to be deleted, would keep
 *  everybody with such an address out. One that is missing here costs that. */
const MAIL_SERVICES = new Set(
  `126.com 163.com aim.com alice.it aol.com att.net bell.net bellsouth.net
  bigpond.com bk.ru bluewin.ch bol.com.br btinternet.com centurylink.net
  charter.net comcast.net cox.net daum.net duck.com earthlink.net email.com
  email.cz fastmail.com fastmail.fm foxmail.com free.fr freenet.de hanmail.net
  hey.com hushmail.com icloud.com inbox.com inbox.lv inbox.ru interia.pl
  juno.com laposte.net libero.it list.ru live.be live.ca live.co.uk live.com
  live.com.au live.com.mx live.de live.dk live.fr live.it live.nl live.no
  live.se mac.com mail.com mail.de mail.ru mailbox.org mailfence.com me.com
  msn.com naver.com ntlworld.com o2.pl onet.pl optonline.net orange.fr
  outlook.at outlook.be outlook.cl outlook.co outlook.co.id outlook.co.il
  outlook.co.th outlook.com outlook.com.ar outlook.com.au outlook.com.br
  outlook.com.gr outlook.com.tr outlook.com.vn outlook.cz outlook.de outlook.dk
  outlook.es outlook.fr outlook.hu outlook.ie outlook.in outlook.it outlook.jp
  outlook.kr outlook.ph outlook.pt outlook.sa outlook.sg outlook.sk pm.me
  posteo.de proton.me protonmail.com qq.com rediffmail.com rocketmail.com
  rogers.com sbcglobal.net seznam.cz sfr.fr shaw.ca sina.com sky.com skynet.be
  sympatico.ca t-online.de talktalk.net telenet.be telus.net terra.com.br tin.it
  tiscali.it tuta.com tuta.io tutanota.com tutanota.de uol.com.br verizon.net
  videotron.ca virgilio.it virginmedia.com wanadoo.fr web.de wp.pl ya.ru
  ymail.com ziggo.nl zoho.com`.split(/\s+/)
)
/** These have an ending for each country: `yahoo.co.uk`. */
const MAIL_ANYWHERE = /^(?:gmail|gmx|googlemail|hotmail|yahoo|yandex)\./

export const isMailService = (domain: string): boolean =>
  MAIL_SERVICES.has(domain) || MAIL_ANYWHERE.test(domain)

/** Parts of a path that are never somebody's name, on any of them. One letter
 *  isn't either: `calendly.com/d/…`, `t.me/s/…`. */
const NOBODY = new Set(
  `_u about accounts add addlist addstickers ads app apps bepatron blog
  bookmarks boost business careers categories category ch channel channels
  checkpoint collections commerce company compose contact cw dashboard
  datasets dialog direct directory discover docs donate embed en enterprise
  event events explore features feed flx friends fundraisers gallery games
  gaming gigs groups hashtag help home ideas intent invite invites jobs join
  joinchat legal live login marketplace me media memories message messages
  models ni notes notifications ondemand oneclick-ui orgs papers pe permalink
  photo photos pin places plugins policies popular post posts pricing privacy
  profile public qr recover reel reels reviews saved search settings share
  share_channel sharer shop shots showcase signin signup spaces sponsors
  status store stories story tag tagged tags team terms today topics tos tr
  trending tv unavailable unlock unsupportedbrowser user users video videos
  view watch`.split(/\s+/)
)

const named = (part: string | undefined): string | null => {
  const name = part?.toLowerCase().replace(/^@/, "")
  if (!name || name.length === 1 || NOBODY.has(name)) return null
  return /^\+|\.(?:php|html?)$/.test(name) ? null : name
}

/** `linktr.ee/larkhaven` */
const first: Account = ([part]) => named(part)

/** Where a profile is all there is in the path: more is a folder of theirs. */
const alone: Account = (parts) => (parts.length === 1 ? named(parts[0]) : null)

/** `wa.me/15550100200`: the others are short links. */
const phone: Account = ([part = ""]) => /^\+?(\d+)$/.exec(part)?.[1] ?? null

/** `patreon.com/larkhaven`, and `patreon.com/c/larkhaven` for the same. */
const patreon: Account = (parts, url) =>
  alone(/^cw?$/.test(parts[0] ?? "") ? parts.slice(1) : parts, url)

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
  if (host === "etsy.com" || host === "www") return null
  return ITS_OWN.has(host ?? "") ? null : named(host)
}

const apple: Account = (parts) =>
  parts.find((part) => /^id\d+$/.test(part)) ?? null

const google: Account = (parts, url) => {
  if (url.hostname === "sites.google.com")
    return under("view", "site")(parts, url)
  if (url.hostname !== "play.google.com") return null
  if (parts.at(-1) !== "details") return null
  // Decoded, so it could hold anything: only what an app's id can be.
  const app = url.searchParams.get("id") ?? ""
  return /^[a-z]\w*(?:\.\w+)+$/i.test(app) ? `app/${app}` : null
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
  [under("companies"), "ycombinator.com himalayas.app workatastartup.com"],
  [under("organization", "person"), "crunchbase.com"],
  [either(at, under("products")), "producthunt.com"],
  [snapchat, "snapchat.com"],
  [at, "tiktok.com threads.com medium.com substack.com"],
  [phone, "wa.me"],
  [patreon, "patreon.com"],
  [alone, "instagram.com vimeo.com"],
  [
    first,
    `x.com pinterest.com github.com gitlab.com bitbucket.org huggingface.co
    t.me twitch.tv soundcloud.com behance.net dribbble.com ko-fi.com
    buymeacoffee.com linktr.ee beacons.ai bio.link bio.site lnk.bio linkin.bio
    taplink.cc allmylinks.com solo.to campsite.bio msha.ke hoo.be about.me
    heylink.me direct.me stan.store milkshake.app g.page calendly.com cal.com
    vagaro.com fiverr.com tumblr.com lever.co greenhouse.io ashbyhq.com
    workable.com smartrecruiters.com flow.page linkpop.com bento.me link.me
    linkr.bio bmc.link`,
  ],
  // Shops, bookings, maps, lists, files, and links that hide where they go.
  [
    nobodys,
    `1drv.ms a.co airbnb.com airtable.com alignable.com amazon.com amzn.com
    amzn.to angel.co angi.com app.google archive.org bbb.org bit.ly bitly.com
    booking.com booksy.com buff.ly canva.com careers-page.com
    cargocollective.com chownow.com clover.com craigslist.org cutt.ly
    depop.com discord.com discord.gg discordapp.com doordash.com dropbox.com
    dub.sh ebay.com etsy.me eventbrite.com expedia.com exploretock.com
    fareharbor.com fb.watch forms.gle foursquare.com fresha.com g.co
    getjobber.com glassdoor.com gofund.me gofundme.com goo.gl grnh.se
    groupon.com grubhub.com gusto.com healthgrades.com homeadvisor.com
    homestars.com housecallpro.com houzz.com hubs.ly hubspot.com ig.me
    indeed.com instacart.com instagr.am is.gd issuu.com jobicy.com jobvite.com
    jotform.com kickstarter.com kijiji.ca live.com lnkd.in mailchi.mp
    manta.com mapquest.com maps.apple meetup.com mindbodyonline.com
    myspace.com myworkdayjobs.com nextdoor.com notion.so opentable.com
    order.online ow.ly paylocity.com pin.it popl.co poshmark.com posts.gle
    psychologytoday.com qr.codes qrco.de ratemds.com rb.gy realtor.ca
    realtor.com rebrand.ly redbubble.com redd.it remotejobs.org remoteok.com
    resy.com rippling.com schedulicity.com seamless.com search.app
    share.google shop.app shopify.com shorturl.at skipthedishes.com skool.com
    slicelife.com spotify.com spotify.link square.link squareup.com
    storage.googleapis.com streetfoodfinder.com styleseat.com superpages.com
    surveymonkey.com t.co t.ly theknot.com thumbtack.com tiny.cc tinyurl.com
    toasttab.com tr.ee trib.al tripadvisor.com ubereats.com upwork.com
    vrbo.com wa.link weddingwire.ca weddingwire.com weworkremotely.com
    whatsapp.com wix.com wixstatic.com wp.me wsimg.com yellowpages.ca
    yellowpages.com youtu.be zeffy.com zillow.com ziprecruiter.com zocdoc.com
    zomato.com zoom.us`,
  ],
]

/** The same network under another address. */
const ALSO: Record<string, string> = {
  "fb.com": "facebook.com",
  "fb.me": "facebook.com",
  "m.me": "facebook.com",
  "messenger.com": "facebook.com",
  "telegram.me": "t.me",
  "threads.net": "threads.com",
  "twitter.com": "x.com",
}

const PLATFORMS = new Map<string, Platform>(
  RULES.flatMap(([account, names]) =>
    names.split(/\s+/).map((name) => [name, { name, account }] as const)
  )
)

/** Those with an address in each country: `google.ca`, `yelp.co.uk`. */
const WORLDWIDE = new Set(
  `airbnb amazon ebay eventbrite glassdoor google indeed nextdoor opentable
  pinterest tripadvisor yelp`.split(/\s+/)
)
function worldwide(domain: string): string | undefined {
  const name = /^([a-z]+)\.(?:com?\.)?[a-z]{2}$/.exec(domain)?.[1]
  return name && WORLDWIDE.has(name) ? `${name}.com` : undefined
}

export const platformOf = (domain: string): Platform | undefined =>
  PLATFORMS.get(ALSO[domain] ?? worldwide(domain) ?? domain)
