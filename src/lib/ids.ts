// Record ids (SPEC-foundation C0): UUIDv7, made by the database or newId(),
// typed per entity so a lead's id can't be passed for a deal's.
import { z } from "zod"
import { uuidv7 } from "./uuidv7.ts"

/** `type LeadId = Id<"Lead">` */
export type Id<B extends string> = string & { readonly __brand: B }

export const newId = <B extends string>(): Id<B> => uuidv7() as Id<B>

/** An id that comes from outside: `z.object({ leadId: idSchema<"Lead">() })` */
export const idSchema = <B extends string>() =>
  z.uuidv7().transform((id) => id as Id<B>)
