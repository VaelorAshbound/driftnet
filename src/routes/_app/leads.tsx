import { createFileRoute } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { TabScreen, screenTitle } from "#/components/shell/screen"
import { WaitingScreen } from "#/modules/leads/ui/list/waiting-list"
import { sourceIn, viewIn } from "#/modules/leads/ui/list/words"

// After the page itself, which stays under its 160 kB (.size-limit.mjs).
const LeadList = lazy(() => import("#/modules/leads/ui/list/lead-list"))

export const Route = createFileRoute("/_app/leads")({
  head: () => screenTitle("Leads"),
  // Not the words of a search: they can be a name (SPEC-leads, Screens).
  validateSearch: ({ view, source }: Record<string, unknown>) => ({
    view: viewIn(view),
    source: sourceIn(source),
  }),
  component: LeadsScreen,
})

function LeadsScreen() {
  return (
    <TabScreen name="Leads">
      <Suspense fallback={<WaitingScreen />}>
        <LeadList />
      </Suspense>
    </TabScreen>
  )
}
