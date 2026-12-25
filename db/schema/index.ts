// Drizzle tables, one file per module (src/modules/<id>/schema.ts), are
// re-exported here: Void's db reads this barrel (gotchas, "Void + TypeScript").
export * from "../../src/modules/foundation/schema.ts"
export * from "../../src/modules/leads/schema.ts"
