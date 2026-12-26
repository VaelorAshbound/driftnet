import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router"
import { expect, test, vi } from "vite-plus/test"
import { followAddress, openBeside, toLead } from "./address.ts"
import { leadsPage } from "./leads-page.ts"

// DN-69: the address, its history entry and the Leads tab stay together.
async function leadsAt(at = "/leads", words?: string) {
  const root = createRootRoute()
  const history = createMemoryHistory({ initialEntries: [at] })
  if (words) history.replace(at, { ...history.location.state, words })
  const router = createRouter({
    history,
    // Vitest has no `document`, so it would think it is a server.
    isServer: false,
    origin: "http://localhost",
    routeTree: root.addChildren([
      createRoute({ getParentRoute: () => root, path: "/leads" }),
      createRoute({
        getParentRoute: () => root,
        path: "/slow",
        loader: () => new Promise((done) => setTimeout(done, 60)),
      }),
    ]),
  })
  await router.load()
  // As <RouterProvider> does.
  history.subscribe(() => void router.load())
  const page = leadsPage({ report: async () => undefined })
  const said = () => router.state.location.state.words
  return { router, page, said }
}
const NEW = { view: "new", sourceId: "" } as const

test("the words of the entry are asked for; new ones are written in it", async () => {
  const { router, page, said } = await leadsAt("/leads", "lark")
  const stop = followAddress(page, router, NEW)
  expect(page.state()).toMatchObject({ words: "lark", typed: "lark" })
  void page.search("")
  await vi.waitFor(() => expect(said()).toBe(""))
  expect(router.state.location.href).toBe("/leads")
  expect(router.history.length).toBe(1)

  // Not after it stopped.
  stop()
  void page.open({ ...NEW, words: "oak" })
  await new Promise((done) => setTimeout(done, 20))
  expect(said()).toBe("")
})

test("a source that the page let go of goes from the address", async () => {
  const source = "sources-places.map"
  const { router, page, said } = await leadsAt(`/leads?source=${source}`)
  followAddress(page, router, { view: "new", sourceId: source })
  void page.find("lark")
  await vi.waitFor(() => expect(said()).toBe("lark"))
  expect(router.state.location.href).toBe("/leads")
  expect(router.history.length).toBe(1)
  // It is the same question: nothing is asked anew.
  followAddress(page, router, NEW)
  expect(page.state().isEverywhere).toBe(true)
})

test("the source goes too when the words stay the same", async () => {
  const source = "sources-places.map"
  const { router, page } = await leadsAt(`/leads?source=${source}`, "lark")
  followAddress(page, router, { view: "new", sourceId: source })
  void page.find("lark")
  await vi.waitFor(() => expect(router.state.location.href).toBe("/leads"))
  expect(router.state.location.state.words).toBe("lark")
})

test("back to an entry of the same address asks for its words", async () => {
  const { router, page, said } = await leadsAt()
  followAddress(page, router, NEW)
  router.history.push("/leads", { words: "lark" })
  await vi.waitFor(() => expect(said()).toBe("lark"))
  void page.open({ ...NEW, words: "lark" })
  router.history.back()
  await vi.waitFor(() => expect(page.state().words).toBe(""))
  router.history.forward()
  await vi.waitFor(() => expect(page.state().words).toBe("lark"))
})

test("back to another address is not its business", async () => {
  const { router, page, said } = await leadsAt("/leads?view=saved", "oak")
  router.history.push("/leads", { words: "lark" })
  await vi.waitFor(() => expect(said()).toBe("lark"))
  followAddress(page, router, NEW)
  router.history.back()
  await vi.waitFor(() => expect(router.state.location.search).not.toEqual({}))
  expect(page.state().words).toBe("lark")
})

test("the tab beside this one opens on New, whatever it had", async () => {
  const { page } = await leadsAt()
  void page.open({ view: "saved", sourceId: "a.b", words: "lark" })
  openBeside(page)
  expect(page.state()).toMatchObject({ view: "new", sourceId: "", words: "" })
})

test("on the way to another page nothing is written in its entry", async () => {
  const { router, page } = await leadsAt()
  followAddress(page, router, NEW)
  router.history.push("/slow")
  void page.open({ ...NEW, words: "lark" })
  await vi.waitFor(() =>
    expect(router.state.resolvedLocation?.pathname).toBe("/slow")
  )
  expect(router.state.location.state.words).toBeUndefined()
})

test("a lead's page opens at its address", () => {
  const navigate = vi.fn<() => Promise<void>>(async () => {})
  toLead({ navigate } as never)("0193c7d2", "Anchor")
  expect(navigate).toHaveBeenCalledExactlyOnceWith({
    to: "/leads/$leadId",
    params: { leadId: "0193c7d2" },
    state: { leadName: "Anchor" },
  })
})
