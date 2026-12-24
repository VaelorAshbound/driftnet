import { RouterContextProvider } from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { anyRouter } from "#test/support/any-router.ts"
import NotFoundPage from "./not-found-page.tsx"

test("an unknown address: the 404, with the app's menu around it", () => {
  const html = renderToString(
    <RouterContextProvider router={anyRouter()}>
      <NotFoundPage />
    </RouterContextProvider>
  )
  expect(html).toContain("This page doesn&#x27;t exist")
  expect(html).toContain('data-slot="frame"')
})
