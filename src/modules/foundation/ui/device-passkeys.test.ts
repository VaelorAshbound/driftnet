import { expect, test, vi } from "vite-plus/test"
import { devicePasskeys } from "./device-passkeys.ts"

// The code that didn't come. When it does: passkey.test.ts.
vi.mock("./passkey.ts", () => {
  throw new Error("Failed to fetch dynamically imported module")
})

test("a passkey whose code didn't come is a try that failed", async () => {
  const ask = { signal: new AbortController().signal, onAnswered: () => {} }
  expect(await devicePasskeys.signIn(ask)).toEqual({ kind: "failed" })
  expect(await devicePasskeys.add(ask)).toEqual({ kind: "failed" })
  // The passkey is gone from Driftnet either way.
  await expect(devicePasskeys.forget("credential")).resolves.toBeUndefined()
})
