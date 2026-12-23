import { describe, expect, expectTypeOf, test } from "vite-plus/test"
import type { z } from "zod"
import { idSchema, newId, type Id } from "./ids"
import { timestampOf } from "./uuidv7"

type LeadId = Id<"Lead">
type OwnerId = Id<"Owner">

describe("newId", () => {
  test("makes a UUIDv7 that carries its own creation time", () => {
    const before = Date.now()
    const id = newId<"Lead">()
    expect(id).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
    )
    expect(timestampOf(id)).toBeGreaterThanOrEqual(before)
    expect(timestampOf(id)).toBeLessThanOrEqual(Date.now())
  })

  test("one entity's id doesn't pass for another's, nor a plain string", () => {
    expectTypeOf(newId<"Lead">()).toEqualTypeOf<LeadId>()
    expectTypeOf<LeadId>().toExtend<string>()
    expectTypeOf<LeadId>().not.toExtend<OwnerId>()
    expectTypeOf<string>().not.toExtend<LeadId>()
  })
})

describe("idSchema", () => {
  test("reads an id from outside, typed for its entity", () => {
    const id = newId<"Lead">()
    const read = idSchema<"Lead">().parse(id)
    expect(read).toBe(id)
    expectTypeOf(read).toEqualTypeOf<LeadId>()
  })

  test("a typed caller can't send another entity's id, nor any string", () => {
    const schema = idSchema<"Lead">()
    expectTypeOf<z.input<typeof schema>>().toEqualTypeOf<LeadId>()
  })

  test.each([
    ["another version (v4)", "3f2b8c1e-5d4a-4f6b-9c3d-1a2b3c4d5e6f"],
    ["not a UUID", "lead-1"],
    ["written in capitals", newId().toUpperCase()],
    ["nothing", ""],
  ])("refuses %s", (_, given) => {
    expect(idSchema<"Lead">().safeParse(given).success).toBe(false)
  })
})
