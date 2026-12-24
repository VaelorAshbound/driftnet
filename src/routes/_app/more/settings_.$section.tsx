import { createFileRoute, notFound } from "@tanstack/react-router"
import { lazy, Suspense } from "react"
import { SETTINGS } from "#/components/shell/places"
import { PageScreen, screenTitle } from "#/components/shell/screen"
import {
  isSection,
  TITLES,
} from "#/modules/foundation/ui/settings/section-titles"
import { WaitingCard } from "#/modules/foundation/ui/settings/waiting-card"

const SectionForm = lazy(
  () => import("#/modules/foundation/ui/settings/section-form")
)

export const Route = createFileRoute("/_app/more/settings_/$section")({
  loader({ params: { section } }) {
    if (!isSection(section)) throw notFound()
    return { id: section, title: TITLES[section] }
  },
  head: ({ loaderData }) => screenTitle(loaderData?.title ?? "Settings"),
  component: SectionScreen,
})

function SectionScreen() {
  const { id, title } = Route.useLoaderData()
  return (
    <PageScreen name={title} up={SETTINGS}>
      <Suspense fallback={<WaitingCard />}>
        <SectionForm key={id} id={id} />
      </Suspense>
    </PageScreen>
  )
}
