import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router"

/** A router with two pages, for a component that only needs there to be one. */
export function anyRouter() {
  const root = createRootRoute()
  const page = (path: string) =>
    createRoute({ getParentRoute: () => root, path })
  return createRouter({
    routeTree: root.addChildren([page("/"), page("/more")]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
}
