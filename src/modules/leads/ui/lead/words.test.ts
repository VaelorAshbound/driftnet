import { describe, expect, test } from "vite-plus/test"
import { aSighting } from "#test/support/a-lead.ts"
import {
  cut,
  factsOf,
  initials,
  ourPage,
  SHORT,
  webLink,
  whatIsBelow,
} from "./words.ts"

describe("the letters in place of a face", () => {
  test.each([
    ["Larkhaven Bakery", "LB"],
    ["The Tin Roof", "TR"],
    ["The", "T"],
    ["Example Studio Ltd", "ES"],
    ["harbour", "H"],
    ["  (Quay) 2 go", "Q2"],
    ["Émile Østby", "ÉØ"],
    ["𝒜 𝒷", "𝒜𝒷"],
    ["!!!", ""],
  ])("%j: %j", (name, letters) => expect(initials(name)).toBe(letters))
})

describe("a long post", () => {
  test("up to 600 characters it is whole", () => {
    expect(cut("a".repeat(SHORT))).toBeNull()
  })

  test("a longer one ends with a whole word, when one is near", () => {
    const words = "We bake at night. ".repeat(60)
    expect(cut(words)).toMatch(/night\. We…$/)
    const link = `See ${"a".repeat(SHORT)}`
    expect(cut(link)).toBe(`${link.slice(0, SHORT)}…`)
  })
  test("a longer one is cut, never through a character", () => {
    expect(cut(`${"a".repeat(SHORT)}b`)).toBe(`${"a".repeat(SHORT)}…`)
    const smile = `${"a".repeat(SHORT - 1)}😀 and more`
    expect(cut(smile)).toBe(`${"a".repeat(SHORT - 1)}…`)
  })
})

describe("what a source knows besides words", () => {
  test.each([
    [
      { type: "place", address: "2 Quay Street", phone: "555 0100" },
      "2 Quay Street · 555 0100",
    ],
    [
      { type: "place", city: "Larkhaven", region: "Westshore" },
      "Larkhaven · Westshore",
    ],
    [
      { type: "job", work: "contract", pay: "$40 an hour", isRemote: true },
      "Contract · $40 an hour · Remote",
    ],
    [{ type: "job", isRemote: false }, ""],
    [{ type: "launch", tagline: "Bread by boat" }, "Bread by boat"],
    [{ type: "post" }, ""],
    [{ type: "by-hand" }, ""],
  ] as const)("%o: %s", (facts, line) => expect(factsOf(facts)).toBe(line))
})

test("a link of a stranger is only one to a website", () => {
  expect(webLink("https://larkhaven.example/a")).toBe(
    "https://larkhaven.example/a"
  )
  for (const bad of [
    "javascript:alert(1)",
    "//x.example",
    " data:,x",
    undefined,
  ])
    expect(webLink(bad)).toBeUndefined()
})

test("a page of ours is one, another site isn't", () => {
  expect(ourPage("/more/costs")).toBe("/more/costs")
  expect(ourPage("/")).toBe("/")
  for (const bad of ["//x.example", "/\\x.example", "https://x.example", null])
    expect(ourPage(bad)).toBeUndefined()
})

test("the first section says what is in it", () => {
  const map = aSighting()
  expect(whatIsBelow([])).toBe("What they wrote")
  expect(whatIsBelow([map])).toBe("Where they were seen")
  expect(whatIsBelow([map, aSighting({ text: "Hello" })])).toBe(
    "What they wrote"
  )
  expect(whatIsBelow([aSighting({ title: "Hello" })])).toBe("What they wrote")
})
