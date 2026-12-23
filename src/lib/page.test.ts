import { describe, expect, expectTypeOf, test } from "vite-plus/test"
import { z } from "zod"
import { newId, type Id } from "./ids"
import { PageInput, pageSchema, toPage, type Page } from "./page"

const row = (ms: number) => ({ id: newId(), createdAt: new Date(ms) })
const rows = (count: number) =>
  Array.from({ length: count }, (_, i) => row(1_780_000_000_000 - i))

/** The cursor after the last row of a full page of `count` rows. */
const cursorAfter = (count: number) =>
  toPage(rows(count + 1), count).nextCursor ?? ""
const base64url = (text: string) =>
  btoa(text).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")

describe("toPage", () => {
  test("a full page with more behind it points at its last item", () => {
    const all = rows(4)
    const page = toPage(all, 3)
    expect(page.items).toEqual(all.slice(0, 3))
    const { cursor } = PageInput.parse({ cursor: page.nextCursor })
    expect(cursor).toEqual({ createdAt: all[2]?.createdAt, id: all[2]?.id })
  })

  test.each([0, 1, 3])("the last page (%i of 3 rows) has no cursor", (n) => {
    const page = toPage(rows(n), 3)
    expect(page.items).toHaveLength(n)
    expect(page.nextCursor).toBeNull()
  })

  test("the cursor fits a URL and shows no date or id", () => {
    const [first, second] = [row(1_780_000_000_123), row(1_780_000_000_000)]
    const cursor = toPage([first, second], 1).nextCursor
    expect(cursor).toMatch(/^[\w-]+$/)
    expect(cursor).not.toContain(first.id)
  })
})

describe("PageInput", () => {
  test("starts at the first page, 25 items long", () => {
    expect(PageInput.parse({})).toEqual({ limit: 25 })
  })

  test("the cursor's id fits any table's id column, without a cast", () => {
    type Start = NonNullable<z.output<typeof PageInput>["cursor"]>
    expectTypeOf<Start["id"]>().toExtend<Id<"Lead">>()
    expectTypeOf<Start["id"]>().toExtend<Id<"Deal">>()
  })

  test.each([1, 100])("takes a limit of %i", (limit) => {
    expect(PageInput.parse({ limit })).toEqual({ limit })
  })

  test.each([0, 101, 2.5, -1])("refuses a limit of %d", (limit) => {
    expect(PageInput.safeParse({ limit }).success).toBe(false)
  })

  test.each([
    ["cut short", cursorAfter(1).slice(0, -4)],
    ["longer", `${cursorAfter(1)}AAAA`],
    ["not base64url", "%%%"],
    ["empty", ""],
    ["a time that isn't one", base64url(`soon.${newId()}`)],
    ["a time out of a Date's range", base64url(`9e99.${newId()}`)],
    ["a time no database column holds", base64url(`${10 ** 14}.${newId()}`)],
    ["an id that isn't one", base64url("1780000000000.1 or 1=1")],
    ["written another way", base64url(`01780000000000.${newId()}`)],
    ["very long", "A".repeat(10_000)],
  ])("refuses a tampered cursor: %s", (_, cursor) => {
    const result = PageInput.safeParse({ cursor })
    expect(result.error?.issues[0]?.path).toEqual(["cursor"])
  })
})

test("pageSchema describes a page of anything", () => {
  const schema = pageSchema(z.object({ name: z.string() }))
  const page = { items: [{ name: "Larkhaven" }], nextCursor: null }
  expect(schema.parse(page)).toEqual(page)
  expect(schema.safeParse({ items: [{}], nextCursor: null }).success).toBe(
    false
  )
  expectTypeOf(schema.parse(page)).toEqualTypeOf<Page<{ name: string }>>()
})
