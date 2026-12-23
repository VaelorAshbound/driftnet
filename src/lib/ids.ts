// Record ids (SPEC-foundation C0): UUIDv7, made by the database or newId(),
// typed per entity so a lead's id can't be passed for a deal's.
import { z } from "zod"
import { uuidv7 } from "./uuidv7.ts"

/** `type LeadId = Id<"Lead">` */
export type Id<B extends string> = string & { readonly __brand: B }

export const newId = <B extends string>(): Id<B> => uuidv7() as Id<B>

const UUID_V7 =
  /^[\da-f]{8}-[\da-f]{4}-7[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/

/** Lowercase only, as newId() and Postgres write them: one id, one spelling.
 *  `Id<never>` fits any entity: only the caller knows which it is. */
export const isId = (value: unknown): value is Id<never> =>
  typeof value === "string" && UUID_V7.test(value)

/** An id that comes from outside: `z.object({ leadId: idSchema<"Lead">() })` */
export const idSchema = <B extends string>() =>
  z.custom<Id<B>>(isId, "This isn't an id.")
