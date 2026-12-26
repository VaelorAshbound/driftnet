import { afterEach, expect, test, vi } from "vite-plus/test"

// DN-98: our server writes the first leads into the page (ADR 0017), and
// React draws them again when the device would write something else.
afterEach(() => vi.unstubAllEnvs())

test.each(["Pacific/Kiritimati", "Pacific/Pago_Pago"])(
  "a day is the same one on our server and on a device in %s",
  async (zone) => {
    vi.stubEnv("TZ", zone)
    vi.resetModules()
    const { ago } = await import("./words.ts")
    const inJune = new Date("2026-06-01T23:30:00Z")
    expect(ago(inJune, Date.parse("2026-07-01"))).toBe("1 June")
    expect(inJune.getTimezoneOffset()).not.toBe(0)
  }
)
