import { createFileRoute, useMatch } from "@tanstack/react-router"
import { createIsomorphicFn } from "@tanstack/react-start"
import { getRequest, setResponseHeader } from "@tanstack/react-start/server"
import { db } from "void/db"
import { env as secrets } from "void/env"
import { TabScreen, screenTitle } from "#/components/shell/screen"
import { HOLDS_DATA } from "#/lib/kept"
import { LeadsTab } from "#/modules/leads/ui/list/leads-tab"
import { sourceIn, viewIn } from "#/modules/leads/ui/list/words"
import { type Asked, firstLeads } from "#/server/first-leads"

// Only for the page itself (ADR 0017). In the browser the list asks our API.
const bring = createIsomorphicFn()
  .server(async (asked: Asked) => {
    const config = { db, secret: secrets.BETTER_AUTH_SECRET }
    const brought = await firstLeads(config, getRequest(), asked)
    // Also when they only may come: this goes out before they do.
    if (brought.ready || brought.later) setResponseHeader(HOLDS_DATA, "leads")
    return brought
  })
  .client((): Awaited<ReturnType<typeof firstLeads>> => ({}))

export const Route = createFileRoute("/_app/leads")({
  head: () => screenTitle("Leads"),
  // Not the words of a search: they can be a name (SPEC-leads, Screens).
  validateSearch: ({ view, source }: Record<string, unknown>) => ({
    view: viewIn(view),
    source: sourceIn(source),
  }),
  loaderDeps: ({ search: { view = "new", source = "" } }) => ({
    view,
    sourceId: source,
  }),
  loader: ({ deps }) => bring(deps),
  component: LeadsScreen,
})

function LeadsScreen() {
  // Not Route.useLoaderData(): beside another tab, under a swipe, it is drawn
  // outside its route (ADR 0005).
  const here = useMatch({ from: "/_app/leads", shouldThrow: false })
  return (
    <TabScreen name="Leads">
      <LeadsTab brought={here?.loaderData ?? {}} />
    </TabScreen>
  )
}
