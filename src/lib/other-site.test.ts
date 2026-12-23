import { describe, expect, test } from "vite-plus/test"
import { fromOtherSite } from "./other-site"

const URL_HERE = "https://app.example.test/api/rpc/leads/list"

describe("fromOtherSite", () => {
  test.each([
    ["our own page", { "sec-fetch-site": "same-origin" }, false],
    ["a page elsewhere", { "sec-fetch-site": "cross-site" }, true],
    ["a sibling domain", { "sec-fetch-site": "same-site" }, true],
    ["an address typed by hand", { "sec-fetch-site": "none" }, true],
    [
      "a page elsewhere that names our origin",
      { "sec-fetch-site": "cross-site", origin: "https://app.example.test" },
      true,
    ],
    // Safari before 16.4 sends Origin and cookies, but no Sec-Fetch-Site.
    ["an old browser, our page", { origin: "https://app.example.test" }, false],
    ["an old browser, a sibling", { origin: "https://example.test" }, true],
    ["an old browser, a hidden origin", { origin: "null" }, true],
    ["no browser at all", {}, false],
  ])("%s", (_, headers, refused) => {
    expect(fromOtherSite(URL_HERE, headers)).toBe(refused)
  })
})
