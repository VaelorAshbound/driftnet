import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import DevicesScreen from "./devices-screen.tsx"

test("on the server the passkeys stand among the other cards", () => {
  const html = renderToString(<DevicesScreen />)
  const at = ["Signed-in devices", "Passkeys", "Password", "Two-factor"].map(
    (title) => html.indexOf(`>${title}<`)
  )
  expect(at.every((place) => place > 0)).toBe(true)
  expect(at).toEqual(at.toSorted((a, b) => a - b))
})
