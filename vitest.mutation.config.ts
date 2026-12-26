import { defineConfig } from "vite-plus"
import base from "./vite.config.ts"

// What Stryker runs (stryker.config.mjs): every unit test, or only those
// scripts/mutation.ts names (OWN_TESTS). Not by Stryker's own `testFiles`:
// with that it turns a mistake on after the files have loaded, too late for
// an entry of a list that is read at start, and calls it unnoticed (DN-87,
// Stryker 10.1.1).
const only = process.env.MUTATION_TESTS

export default defineConfig({
  ...base,
  test: { ...base.test, ...(only && { include: [only] }) },
})
