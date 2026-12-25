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
    ["https://larkhaven.github.io/tool", "domain", "larkhaven.github.io"],
    ["https://shop.larkhaven.co.uk", "domain", "larkhaven.co.uk"],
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
  ])("many share it, and it doesn't say whose: %s", (website) => {
    expect(siteKey(website)).toBeNull()
  })
})
