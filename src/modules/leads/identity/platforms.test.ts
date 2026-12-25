import { describe, expect, test } from "vite-plus/test"
import { siteKey } from "./website.ts"

// Each rule at its edges. A link that is read wrongly mixes two strangers.
describe("whose page it is", () => {
  test.each([
    ["https://facebook.com/lark-12345", "facebook.com/lark-12345"],
    ["https://facebook.com/lark-100011112222", "facebook.com/100011112222"],
    [
      "https://facebook.com/Pages/Lark/100011112222",
      "facebook.com/100011112222",
    ],
    ["https://facebook.com/pg/lark/about", "facebook.com/lark"],
    ["https://fb.com/lark", "facebook.com/lark"],
    ["https://m.me/lark", "facebook.com/lark"],
    ["https://telegram.me/lark", "t.me/lark"],
    ["https://threads.net/@lark", "threads.com/@lark"],
    ["https://twitter.com/Lark", "x.com/lark"],
    ["https://linkedin.com/Company/lark", "linkedin.com/company/lark"],
    ["https://linkedin.com/school/lark", "linkedin.com/school/lark"],
    ["https://linkedin.com/showcase/lark", "linkedin.com/showcase/lark"],
    ["https://bsky.app/profile/lark.example", "bsky.app/profile/lark.example"],
    ["https://reddit.com/user/lark", "reddit.com/user/lark"],
    ["https://crunchbase.com/person/lark", "crunchbase.com/person/lark"],
    ["https://producthunt.com/@lark", "producthunt.com/@lark"],
    ["https://snapchat.com/add/lark", "snapchat.com/lark"],
    ["https://snapchat.com/@lark", "snapchat.com/lark"],
    ["https://etsy.com/shop/lark", "etsy.com/lark"],
    ["https://etsy.com/ca/shop/lark", "etsy.com/lark"],
    ["https://lark.etsy.com", "etsy.com/lark"],
    ["https://patreon.com/c/lark/posts", null],
    ["https://patreon.com/c/lark", "patreon.com/lark"],
    ["https://social.example/@a%40b.example", "social.example/@a@b.example"],
    [
      "https://apps.apple.com/us/app/grid2048/id111222333",
      "apple.com/id111222333",
    ],
    [
      "https://apps.apple.com/us/app/id2048x/id111222333",
      "apple.com/id111222333",
    ],
  ])("%s", (link, value) => {
    expect(siteKey(link)?.value ?? null).toBe(value)
  })
})

describe("nobody's", () => {
  test.each([
    "https://instagram.com/lark/reel/a",
    "https://tiktok.com/@",
    "https://tiktok.com/lark",
    "https://facebook.com/pages/Lark/12345",
    "https://wa.me/1555abc",
    "https://wa.me/a1555",
    "https://play.google.com/store/apps/details?id=lark",
    "https://play.google.com/store/apps/details?id=1.a.b",
    "https://google.com.mx/maps/a",
    "https://github.com/+lark",
    "https://github.com/lark.html",
    "https://github.com/a",
  ])("%s", (link) => {
    expect(siteKey(link)).toBeNull()
  })
})

describe("a site of its own that only looks like one of theirs", () => {
  test.each([
    ["https://lark-google.ca", "lark-google.ca"],
    ["https://google.larkhaven.ca", "larkhaven.ca"],
    ["https://blog.ca", "blog.ca"],
    ["https://shop.larkhaven.example", "larkhaven.example"],
    ["https://notfacebook.com/lark", "notfacebook.com"],
  ])("%s", (link, value) => {
    expect(siteKey(link)).toEqual({ type: "domain", value })
  })
})
