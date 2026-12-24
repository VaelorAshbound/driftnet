// The sections of Settings, each in one line (docs/design/screens.md §3,
// Drill in).
import { CaretRightIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { useEffect, useSyncExternalStore } from "react"
import { Badge } from "#/components/ui/badge"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemTitle,
} from "#/components/ui/item"
import { Progress } from "#/components/ui/progress"
import { LoadingStatus } from "#/components/ui/skeleton"
import { focusField } from "../form"
import {
  linesOf,
  type SettingsList,
  settingsList,
  TRY_AGAIN,
} from "./settings-list-page"
import { WaitingCard } from "./waiting-card"

export default function SettingsSections({
  page = settingsList,
}: {
  page?: SettingsList
}) {
  const { settings, failed, focus } = useSyncExternalStore(
    page.subscribe,
    page.state,
    page.state
  )
  useEffect(() => page.watch(window), [page])
  useEffect(() => focusField(focus, document), [focus])
  const lines = settings ? linesOf(settings) : []
  return (
    <>
      <LoadingStatus>
        {settings || failed ? "" : "Loading settings"}
      </LoadingStatus>
      {failed ? (
        <Card>
          <CardContent className="flex flex-col items-start gap-4">
            <p role="alert">Settings didn’t load.</p>
            <Button
              id={TRY_AGAIN}
              type="button"
              variant="secondary"
              onClick={page.tryAgain}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : null}
      {settings || failed ? null : <WaitingCard />}
      <HowFar lines={lines} />
      {settings ? (
        <Card className="py-0">
          <ul aria-label="Sections" className="list-[''] divide-y">
            {lines.map((section) => (
              <li key={section.id}>
                <Section {...section} />
              </li>
            ))}
          </ul>
        </Card>
      ) : null}
    </>
  )
}

type Lines = ReturnType<typeof linesOf>

function Section({ id, title, purpose, line }: Lines[number]) {
  return (
    <Item
      render={<Link to="/more/settings/$section" params={{ section: id }} />}
      className="flex-nowrap rounded-none focus-visible:-outline-offset-4 focus-visible:ring-inset in-[li:first-child]:rounded-t-xl in-[li:last-child]:rounded-b-xl"
    >
      <ItemContent className="min-w-0 wrap-anywhere">
        <ItemTitle className="line-clamp-none">{title}</ItemTitle>
        <ItemDescription className="line-clamp-none">
          {line ?? purpose}
        </ItemDescription>
      </ItemContent>
      <ItemActions className="text-muted-foreground">
        {line === null ? <Badge variant="outline">Not set</Badge> : null}
        <CaretRightIcon aria-hidden="true" className="size-5" />
      </ItemActions>
    </Item>
  )
}

const HOW_FAR = "settings-how-far"

/** Only while something isn't set. */
function HowFar({ lines }: { lines: Lines }) {
  const set = lines.filter(({ line }) => line !== null).length
  if (set === lines.length) return null
  return (
    <Card className="wrap-anywhere">
      <CardContent className="flex flex-col gap-2">
        <p id={HOW_FAR} className="text-body-strong">
          {set} of {lines.length} set
        </p>
        <Progress aria-labelledby={HOW_FAR} max={lines.length} value={set} />
        <p className="text-meta text-muted-foreground">
          Other parts of Driftnet wait for the rest. Each one says why.
        </p>
      </CardContent>
    </Card>
  )
}
