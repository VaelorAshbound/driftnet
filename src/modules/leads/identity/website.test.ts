import { describe, expect, test } from "vite-plus/test"
import { siteKey, websiteOf } from "./website.ts"

describe("websiteOf", () => {
  test.each([
    ["https://larkhaven.example/a?b=c#d", "https://larkhaven.example/a?b=c#d"],
    ["larkhaven.example", "https://larkhaven.example/"],
    ["  http://LARKHAVEN.example ", "http://larkhaven.example/"],
  ])("%j is %j", (given, website) => {
    expect(websiteOf(given)).toBe(website)
  })

  test.each([
    ["a script", "javascript:alert(1)"],
    ["a script, in capitals and with a tab", "JAVA\tSCRIPT:alert(1)"],
    ["data", "data:text/html,hello"],
    ["another kind of address", "ftp://larkhaven.example"],
    ["a mail address", "owner@larkhaven.example"],
    ["a mail link", "mailto:owner@larkhaven.example"],
    ["a password in it", "https://owner:secret@larkhaven.example"],
    ["a number", "http://192.0.2.1/"],
    ["a long number", "http://[2001:db8::1]/"],
    ["this machine", "http://localhost:3000"],
    ["words", "coming soon"],
    ["one word", "none"],
    ["not available, with dots", "n.a."],
    ["not available, in capitals", "N.A"],
    ["a password alone", "https://:secret@larkhaven.example"],
    ["an ending alone", "https://co.uk"],
    ["a shop builder itself", "https://www.myshopify.com"],
    ["nothing", ""],
    [
      "more than 2,048 characters",
      `https://larkhaven.example/${"a".repeat(2048)}`,
    ],
  ])("not a website: %s", (_, given) => {
    expect(websiteOf(given)).toBeNull()
  })
})

test("a page on a builder's own address is a website", () => {
  expect(websiteOf("https://medium.com/@jordan")).toBe(
    "https://medium.com/@jordan"
  )
})

describe("siteKey", () => {
  test.each([
    ["https://facebook.com/larkhaven", "page", "facebook.com/larkhaven"],
    ["https://m.me/larkhaven", "page", "facebook.com/larkhaven"],
    [
      "https://facebook.com/pages/Larkhaven/100011112222",
      "page",
      "facebook.com/100011112222",
    ],
    [
      "https://facebook.com/Larkhaven-Bakery-100011112222",
      "page",
      "facebook.com/100011112222",
    ],
    [
      "https://facebook.com/pg/larkhaven/about",
      "page",
      "facebook.com/larkhaven",
    ],
    ["https://twitter.com/larkhaven/status/1", "page", "x.com/larkhaven"],
    ["https://youtube.com/@Larkhaven", "page", "youtube.com/@larkhaven"],
    ["https://youtube.com/channel/UCaB", "page", "youtube.com/channel/UCaB"],
    [
      "https://bsky.app/profile/larkhaven.example",
      "page",
      "bsky.app/profile/larkhaven.example",
    ],
    ["https://github.com/jordansample/tool", "page", "github.com/jordansample"],
    ["https://yelp.ca/biz/larkhaven", "page", "yelp.com/biz/larkhaven"],
    ["https://etsy.com/ca/shop/Larkhaven", "page", "etsy.com/larkhaven"],
    ["https://larkhaven.etsy.com", "page", "etsy.com/larkhaven"],
    ["https://medium.com/@jordansample", "page", "medium.com/@jordansample"],
    ["https://jordansample.medium.com", "domain", "jordansample.medium.com"],
    ["https://snapchat.com/add/larkhaven", "page", "snapchat.com/larkhaven"],
    ["https://social.example/@jordan", "page", "social.example/@jordan"],
    ["https://social.example/users/Jordan", "page", "social.example/@jordan"],
    ["https://social.example/Users/jordan/1", "page", "social.example/@jordan"],
    ["https://forum.example/u/jordan", "page", "forum.example/@jordan"],
    ["https://forum.example/user/12", "page", "forum.example/@12"],
    // Nobody's: the site is a shop, and somebody copied the wrong link.
    ["https://shop.example/users/sign_in", "domain", "shop.example"],
    ["https://shop.example/user/login", "domain", "shop.example"],
    ["https://shop.example/user/register", "domain", "shop.example"],
    ["https://shop.example/users/password/new", "domain", "shop.example"],
    ["https://shop.example/users/", "domain", "shop.example"],
    ["https://shop.example/user/dashboard", "domain", "shop.example"],
    ["https://shop.example/users/unlock", "domain", "shop.example"],
    ["https://shop.example/users/index.php?id=1", "domain", "shop.example"],
    ["https://shop.example/user/show", "domain", "shop.example"],
    ["https://app.example/u/0/inbox", "domain", "app.example"],
    ["https://one.example/username/x", "domain", "one.example"],
    ["https://one.example/menu/x", "domain", "one.example"],
    ["https://shop.example/user/profile.aspx?id=1", "domain", "shop.example"],
    ["https://shop.example/user/profile.html", "domain", "shop.example"],
    ["https://shop.example/user/profile.jsp?id=1", "domain", "shop.example"],
    ["https://shop.example/users/@", "domain", "shop.example"],
    ["https://books.example/user/view/id/1", "page", "books.example/@1"],
    ["https://books.example/user/profile/view/1", "page", "books.example/@1"],
    ["https://books.example/user/detail/1", "page", "books.example/@1"],
    ["https://books.example/user/details/1", "page", "books.example/@1"],
    ["https://books.example/user/info/1", "page", "books.example/@1"],
    ["https://books.example/user/show/1-one", "page", "books.example/@1-one"],
    ["https://books.example/users/view/One", "page", "books.example/@one"],
    ["https://forum.example/u/12", "page", "forum.example/@12"],
    ["https://forum.example/user/5", "page", "forum.example/@5"],
    ["https://forum.example/u/j.o-e", "page", "forum.example/@j.o-e"],
    ["https://forum.example/users/@one", "page", "forum.example/@one"],
    [
      "https://forum.example/u/one@other.example",
      "page",
      "forum.example/@one@other.example",
    ],
    ["https://social.example/users/jörg", "page", "social.example/@j%c3%b6rg"],
    ["https://larkhaven.github.io/tool", "domain", "larkhaven.github.io"],
    ["https://shop.larkhaven.co.uk", "domain", "larkhaven.co.uk"],
    ["https://social.example./@jordan", "page", "social.example/@jordan"],
    ["https://social.example/%40Jordan", "page", "social.example/@jordan"],
    ["https://uni.example/%7Ejordan/cv", "page", "uni.example/~jordan"],
    ["https://facebook.com/studio-54", "page", "facebook.com/studio-54"],
    [
      "https://facebook.com/p/Larkhaven-100011112222",
      "page",
      "facebook.com/100011112222",
    ],
    ["https://facebook.com/@larkhaven", "page", "facebook.com/larkhaven"],
    ["https://facebook.com/larkhaven/about", "page", "facebook.com/larkhaven"],
    ["https://instagram.com/larkhaven/", "page", "instagram.com/larkhaven"],
    ["https://wa.me/+15550100200", "page", "wa.me/15550100200"],
    ["https://patreon.com/cw/larkhaven", "page", "patreon.com/larkhaven"],
    [
      "https://larkhaven.clientsecure.me",
      "domain",
      "larkhaven.clientsecure.me",
    ],
    ["https://youtube.com/c/Larkhaven", "page", "youtube.com/c/larkhaven"],
    ["https://youtube.com/user/Lark", "page", "youtube.com/user/lark"],
    ["https://tiktok.com/@larkhaven", "page", "tiktok.com/@larkhaven"],
    ["https://linkedin.com/in/jordan", "page", "linkedin.com/in/jordan"],
    ["https://reddit.com/u/jordan", "page", "reddit.com/u/jordan"],
    [
      "https://wellfound.com/company/lark",
      "page",
      "wellfound.com/company/lark",
    ],
    [
      "https://www.ycombinator.com/companies/lark",
      "page",
      "ycombinator.com/companies/lark",
    ],
    [
      "https://crunchbase.com/organization/lark",
      "page",
      "crunchbase.com/organization/lark",
    ],
    [
      "https://producthunt.com/products/lark",
      "page",
      "producthunt.com/products/lark",
    ],
    ["https://yelp.co.uk/biz/larkhaven", "page", "yelp.com/biz/larkhaven"],
    ["https://pinterest.fr/larkhaven", "page", "pinterest.com/larkhaven"],
    ["https://apply.workable.com/lark/j/A1", "page", "workable.com/lark"],
    ["https://boards.greenhouse.io/lark/jobs/1", "page", "greenhouse.io/lark"],
    ["https://sites.google.com/view/lark/home", "page", "google.com/view/lark"],
    [
      "https://play.google.com/store/apps/details?id=com.lark.App",
      "page",
      "google.com/app/com.lark.App",
    ],
    [
      "https://apps.apple.com/ca/app/lark/id111222333?l=fr",
      "page",
      "apple.com/id111222333",
    ],
    ["https://larkhaven.janeapp.com", "domain", "larkhaven.janeapp.com"],
    ["https://larkhaven.wordpress.com", "domain", "larkhaven.wordpress.com"],
    [
      "https://larkhaven.squarespace.com",
      "domain",
      "larkhaven.squarespace.com",
    ],
  ])("%s", (website, type, value) => {
    expect(siteKey(website)).toEqual({ type, value })
  })

  test.each([
    "https://facebook.com/",
    "https://facebook.com/groups/larkhaven",
    "https://facebook.com/sharer/sharer.php?u=x",
    "https://facebook.com/profile.php",
    "https://instagram.com/p/abc123",
    "https://x.com/i/flow/login",
    "https://x.com/search?q=larkhaven",
    "https://linkedin.com/feed",
    "https://youtube.com/watch?v=abc",
    "https://youtu.be/abc",
    "https://tiktok.com/tag/larkhaven",
    "https://docs.google.com/forms/d/abc",
    "https://maps.app.goo.gl/abc",
    "https://google.com/maps/place/Larkhaven",
    "https://play.google.com/store/apps",
    "https://apps.apple.com/us/charts",
    "https://etsy.com/listing/123",
    "https://bit.ly/abc",
    "https://doordash.com/store/larkhaven-123",
    "https://social.example/@",
    "https://mail.proton.me/u/0/inbox",
    "https://proton.me/u/one",
    "https://yourwebsite.com/users/one",
    "https://pinterest.com/pin/123",
    "https://calendly.com/d/abc-def",
    "https://boards.greenhouse.io/embed/job_app?for=larkhaven",
    "https://jobs.workable.com/view/abc",
    "https://dribbble.com/shots/123",
    "https://behance.net/gallery/123/larkhaven",
    "https://github.com/orgs/larkhaven",
    "https://huggingface.co/spaces/jordansample/tool",
    "https://twitch.tv/directory/all",
    "https://t.me/s/larkhaven",
    "https://t.me/+abc",
    "https://cal.com/team/larkhaven",
    "https://instagram.com/index.html",
    // A folder isn't an account.
    "https://wa.me/message/ABC",
    "https://wa.me/qr/ABC",
    "https://instagram.com/_u/larkhaven",
    "https://instagram.com/invites/contact/?i=1",
    "https://instagram.com/channel/abc",
    "https://patreon.com/join/larkhaven",
    "https://patreon.com/bePatron?u=1",
    "https://jobs.workable.com/company/abc/jobs-at-lark",
    "https://jobs.smartrecruiters.com/ni/Larkhaven/abc",
    "https://vimeo.com/channels/larkhaven",
    "https://vimeo.com/showcase/123",
    "https://t.me/addlist/abc",
    "https://t.me/addstickers/abc",
    "https://facebook.com/commerce/products/1",
    "https://facebook.com/donate/1/2",
    "https://m.me/ch/abc",
    "https://pinterest.com/ideas/bread/123",
    "https://snapchat.com/unlock/?type=SNAPCODE",
    "https://linkedin.com/company/unavailable",
    "https://linkedin.com/in/me",
    "https://linkedin.com/in/",
    "https://youtube.com/channel/",
    "https://youtube.com/larkhaven",
    "https://etsy.com/ca/shop",
    "https://www.etsy.com/listing/1",
    "https://facebook.com/pages/Larkhaven",
    "https://facebook.com/profile.php?id=a1",
    "https://facebook.com/profile.php?id=1a",
    // The same platforms under another address.
    "https://www.google.ca/maps/place/Larkhaven",
    "https://maps.google.ca/?cid=1",
    "https://google.co.uk/search?q=larkhaven",
    "https://share.google/abc",
    "https://g.co/kgs/abc",
    "https://fb.watch/abc",
    "https://pin.it/abc",
    "https://etsy.me/abc",
    "https://square.link/u/abc",
    "https://amazon.co.uk/dp/1",
    "https://indeed.ca/cmp/larkhaven",
    // Shared parts of a builder.
    "https://open.substack.com/pub/larkhaven",
    "https://link.medium.com/abc",
    "https://app.acuityscheduling.com/schedule.php?owner=11",
    "https://form.typeform.com/to/abc",
    "https://secure.acuityscheduling.com/schedule.php?owner=1",
    "https://static1.squarespace.com/static/abc/menu.pdf",
    "https://help.etsy.com/hc/en-ca",
    "https://checkout.square.site/merchant/abc",
    "https://members.tripod.com/larkhaven",
    // Directories, tools and what a template left behind.
    "https://homestars.com/companies/1-larkhaven",
    "https://yourwebsite.com",
    // Nothing that a database can't keep.
    "https://play.google.com/store/apps/details?id=a%00b",
    "https://play.google.com/store/apps/details?id=a.b%E2%80%AE",
    "https://play.google.com/store/apps/developer?id=a.b",
    "https://google.com/details?id=a.b",
  ])("many share it, and it doesn't say whose: %s", (website) => {
    expect(siteKey(website)).toBeNull()
  })
})

test("a key holds nothing that nobody sees", () => {
  const codes = ["00", "0A", "7F", "E2%80%8B", "E2%80%AE", "ZZ", "40", "7E"]
  const places = [
    "https://facebook.com/a%X",
    "https://facebook.com/profile.php?id=1%X",
    "https://linkedin.com/company/a%X",
    "https://play.google.com/store/apps/details?id=a.b%X",
    "https://social.example/@a%X",
    "https://youtube.com/channel/a%X",
  ]
  for (const place of places)
    for (const code of codes)
      expect(siteKey(place.replace("X", code))?.value ?? "").not.toMatch(
        /[\p{Cc}\p{Cf}\p{Cs}\s]/u
      )
})

test.each([
  "http://www.gmail.com/",
  "https://mail.yahoo.co.uk",
  "https://yahoo.fr/",
  "https://outlook.com/larkhaven",
  "https://outlook.com.br",
  "https://live.co.uk",
  "https://sympatico.ca",
  "https://www.gmx.de",
  "https://proton.me",
  "https://mail.example.icloud.com",
])("%s is where many have their mail, and nobody's website", (website) => {
  expect(siteKey(website)).toBeNull()
})

test("a name like a mail service's is a website like any other", () => {
  const value = "gmail-repairs.example"
  expect(siteKey(`https://${value}`)).toEqual({ type: "domain", value })
  expect(siteKey("https://outlook.example")).not.toBeNull()
})
