import { describe, expect, test } from "vite-plus/test"
import config from "../void.config"

// DN-6: the deployed Worker's settings (void.config.ts → cloudflare, which
// Void copies into dist/server/wrangler.json). Each one was decided on
// purpose; this keeps them from drifting.
const cf = config.cloudflare ?? {}

describe("void.config.ts cloudflare", () => {
  test("served only at app.runtimedrift.dev", () => {
    expect(cf.routes).toEqual([
      { pattern: "app.runtimedrift.dev", custom_domain: true },
    ])
    expect(cf.workers_dev).toBe(false)
    expect(cf.preview_urls).toBe(false)
  })

  test("it runs beside the database (SPEC-foundation §8)", () => {
    expect(cf.placement).toEqual({ region: "aws:us-east-1" })
  })

  test("pages answer without a trailing-slash redirect", () => {
    expect(cf.assets).toMatchObject({ html_handling: "drop-trailing-slash" })
  })
})
