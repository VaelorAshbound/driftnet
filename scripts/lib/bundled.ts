/**
 * Bundled once for the unit tests: together they are some 500 small files,
 * which each test file loaded again (DN-99). Every path of these packages
 * that we import is here: one that isn't would bring a second copy of the
 * package into a test, with an `eq` or an error class of its own.
 */
export const BUNDLED = [
  "void/db",
  "void/schema-pg",
  "drizzle-orm",
  "drizzle-orm/errors",
  "drizzle-orm/pglite",
  "drizzle-orm/pg-core",
  "drizzle-orm/node-postgres",
  "better-auth",
  "better-auth/api",
  "better-auth/minimal",
  "better-auth/db",
  "better-auth/crypto",
  "better-auth/adapters/drizzle",
  "better-auth/plugins/two-factor",
  "better-auth/plugins/captcha",
  "@better-auth/passkey",
  "zod",
]
