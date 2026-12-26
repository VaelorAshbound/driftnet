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
    ["patreon.com/en-US/lark", []],
    ["instagram.com/stories/lark/1", []],
  ])("only what is theirs for sure: %s", (link, pages) => {
    expect(written(pagesOf(`https://${link}`))).toEqual(pages)
  })

  test("nothing of no link", () => {
    expect([pagesOf(null), pagesOf(undefined)]).toEqual([[], []])
  })
})
