import { describe, expect, test } from "vite-plus/test"
import { pagesOf, sitesAround, spellingsOf } from "./spellings.ts"
import { siteKey } from "./website.ts"

const written = (keys: readonly { type: string; value: string }[]) =>
  [...new Set(keys.map(({ type, value }) => `${type}:${value}`))].toSorted()

describe("spellingsOf", () => {
  const LARK_ON_TUMBLR = [
    "domain:lark.tumblr.com",
    "page:bsky.app/profile/lark.tumblr.com",
    "page:tumblr.com/lark",
    "profile:bluesky:lark.tumblr.com",
    "profile:tumblr:lark",
  ]
  test("a site of one's own at a network is their page there", () => {
    expect(
      written(spellingsOf({ type: "domain", value: "lark.tumblr.com" }))
    ).toEqual(LARK_ON_TUMBLR)
  })

  test.each([
    ["page", "reddit.com/user/lark"],
    ["page", "reddit.com/u/lark"],
    ["profile", "reddit:Lark"],
    ["profile", "reddit:@lark"],
  ] as const)("every one leads to the others: %s %s", (type, value) => {
    expect(written(spellingsOf({ type, value }))).toEqual(
      expect.arrayContaining([
        "page:reddit.com/u/lark",
        "page:reddit.com/user/lark",
        "profile:reddit:lark",
      ])
    )
  })

  test.each([
    ["a name that others have too", "name", "lark"],
    ["an address", "email", "lark@tumblr.com"],
    ["an address that begins with a plus", "email", "+lark@one.example"],
    ["a page with another folder", "page", "linkedin.com/company/lark"],
    ["nobody's page", "page", "github.com/"],
  ] as const)("only itself: %s", (_, type, value) => {
    expect(written(spellingsOf({ type, value }))).toEqual([`${type}:${value}`])
  })

  test("one that leads to another, and that one to a third", () => {
    expect(
      written(
        spellingsOf({ type: "page", value: "bsky.app/profile/lark.tumblr.com" })
      )
    ).toEqual(LARK_ON_TUMBLR)
  })

  test("an account as it was written, and in small letters", () => {
    expect(
      written(spellingsOf({ type: "profile", value: "forum:@Jordan" }))
    ).toEqual(["profile:forum:@Jordan", "profile:forum:jordan"])
  })

  /** A page's name is the platform's, and a line that says it another way would
   *  never be found. */
  test.each([
    "https://medium.com/@lark",
    "https://substack.com/@lark",
    "https://tumblr.com/lark",
    "https://bsky.app/profile/lark",
    "https://reddit.com/u/lark",
    "https://youtube.com/@lark",
    "https://facebook.com/lark",
    "https://github.com/lark",
    "https://gitlab.com/lark",
    "https://instagram.com/lark",
    "https://linkedin.com/in/lark",
    "https://producthunt.com/@lark",
    "https://threads.net/@lark",
    "https://tiktok.com/@lark",
    "https://twitter.com/lark",
  ])("the list spells it as siteKey does: %s", (link) => {
    const key = siteKey(link)
    const found = written(spellingsOf(key ?? { type: "name", value: "" }))
    expect(found).toContainEqual(
      expect.stringMatching(/^profile:[a-z-]+:lark$/)
    )
  })
})

describe("sitesAround", () => {
  test.each([
    ["one.example/shop", ["domain:one.example"]],
    ["one.example/@one/a", ["domain:one.example", "page:one.example/@one"]],
    ["instagram.com/lark/reels/", ["page:instagram.com/lark"]],
    ["patreon.com/c/lark/posts", ["page:patreon.com/lark"]],
    ["facebook.com/people/Lark/100012345", ["page:facebook.com/100012345"]],
    [
      "facebook.com/people/Lark/100012345/about",
      ["page:facebook.com/100012345"],
    ],
    [
      "facebook.com/pages/category/Shop/Lark-100012345/about",
      ["page:facebook.com/100012345"],
    ],
    ["facebook.com/profile.php?id=10001", ["page:facebook.com/10001"]],
    ["linkedin.com/company/lark", ["page:linkedin.com/company/lark"]],
    ["one.example/%2540one%2Fa", ["domain:one.example"]],
    ["open.substack.com/pub/lark/p/a", ["domain:lark.substack.com"]],
    ["open.substack.com/pub/a%20b", []],
    [
      "mobile.one.example/users/one",
      [
        "domain:one.example",
        "page:mobile.one.example/@one",
        "page:one.example/@one",
      ],
    ],
    ["m.youtube.com/lark", ["page:youtube.com/@lark"]],
    ["youtube.com/hashtag/lark", []],
    ["youtube.com/results?search_query=lark", []],
    ["youtube.com/embed/abc", []],
    ["youtube.com/playlist?list=abc", []],
    ["youtube.com/gaming", []],
    ["youtube.com/shorts/abc", []],
    ["youtube.com/post/abc", []],
    ["sites.google.com./view/lark", ["page:google.com/view/lark"]],
    ["youtube.com/lark", ["page:youtube.com/@lark"]],
    ["www.youtube.com/lark/videos", ["page:youtube.com/@lark"]],
    ["youtube.com/watch?v=lark", []],
    ["patreon.com/fr/lark", ["page:patreon.com/fr", "page:patreon.com/lark"]],
    ["github.com/hm/lark", ["page:github.com/hm"]],
    ["github.com/users/lark/projects/1", ["page:github.com/lark"]],
    [
      "m.one.example/user/show/1-one",
      [
        "domain:one.example",
        "page:m.one.example/@1-one",
        "page:one.example/@1-one",
      ],
    ],
    ["one.example/user/info/1", ["domain:one.example", "page:one.example/@1"]],
    [
      "m.one.example/@one",
      [
        "domain:one.example",
        "page:m.one.example/@one",
        "page:one.example/@one",
      ],
    ],
    [
      "m.one.example/user/one",
      [
        "domain:one.example",
        "page:m.one.example/@one",
        "page:one.example/@one",
      ],
    ],
    [
      "one.example/users/one/a",
      ["domain:one.example", "page:one.example/@one"],
    ],
    ["bit.ly/abc", []],
    ["instagram.com/reel/abc", []],
  ])("%s", (link, sites) => {
    expect(written(sitesAround(`https://${link}`))).toEqual(sites)
  })
})

describe("pagesOf", () => {
  test.each([
    ["one.example/@one", ["page:one.example/@one"]],
    ["instagram.com/lark/reels", ["page:instagram.com/lark"]],
    ["instagram.com/hm", ["page:instagram.com/hm"]],
    ["vimeo.com/album/111", []],
    ["one.example/users/one", ["page:one.example/@one"]],
    ["t.me/s/lark", ["page:t.me/lark"]],
    ["t.me/s/lark/12", ["page:t.me/lark"]],
    ["telegram.me/s/lark", ["page:t.me/lark"]],
    // Its page with an @ can be another's who writes there too.
    ["open.substack.com/pub/lark", ["domain:lark.substack.com"]],
    ["open.substack.com/pub/x.harbour", []],
    ["open.substack.com/pub/x@harbour", []],
    ["patreon.com/fr/CW/lark", ["page:patreon.com/lark"]],
    ["patreon.com/en-US/c/lark/posts", ["page:patreon.com/lark"]],
    ["sites.google.com./view/lark", ["page:google.com/view/lark"]],
    ["m.one.example/@one", ["page:m.one.example/@one"]],
    ["youtube.com/lark", []],
    ["patreon.com/en-US/lark", []],
    ["instagram.com/stories/lark/1", []],
  ])("only what is theirs for sure: %s", (link, pages) => {
    expect(written(pagesOf(`https://${link}`))).toEqual(pages)
  })

  test("nothing of no link", () => {
    expect([pagesOf(null), pagesOf(undefined)]).toEqual([[], []])
  })
})
