import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import Toasts from "./toasts.tsx"

// Drawn after hydration only, by the root route. Were it ever drawn on the
// server, it must leave nothing the strict CSP blocks.
test("no toast, no trace of one", () => {
  expect(renderToString(<Toasts entry="/assets/index.js" />)).toBe("")
})
