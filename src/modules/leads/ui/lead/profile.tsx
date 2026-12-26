// What a lead's page shows once it is here (DN-73).
import { IntersectIcon } from "@phosphor-icons/react"
import { Button } from "#/components/ui/button"
import { useState } from "react"
import { OFFLINE, OFFLINE_WHY } from "#/modules/foundation/client"
import type { LeadPage as Lead } from "../../contract"
import { ago } from "../list/words"
import { Found } from "./found"
import { Happened } from "./happened"
import {
  HISTORY,
  type LeadPage,
  type LeadPageState,
  SIGHTINGS,
} from "./lead-page"
import { type LeadNotes, notesOf } from "./notes"
import { Notes } from "./notes-section"
import { Section } from "./section"
import { useWide } from "./use-wide"
import { Who } from "./who"
import { isShown, whatIsBelow } from "./words"

export { Leftover } from "./leftover"

/** Who they are, what they wrote, and what happened (the owner's choice,
 *  2026-12-26). From 1024px, who they are stands beside the rest. */
export function Profile({
  lead,
  asked,
  page,
  state: { sightings, events, offline, at, isOldRead },
  notes: given,
}: {
  lead: Lead
  /** The id in the address. */
  asked: string
  page: LeadPage
  state: Pick<
    LeadPageState,
    "sightings" | "events" | "offline" | "at" | "isOldRead"
  >
  notes?: LeadNotes
}) {
  const isWide = useWide()
  const found = (sightings.items ?? []).filter(isShown)
  // Here, so a turned tablet, which puts them beside, loses no word.
  const [notes] = useState(() => given ?? notesOf(page))
  const who = <Who lead={lead} at={at} />
  const written = (
    <Notes {...{ lead, notes, offline, at }} isOpenAtFirst={isWide} />
  )
  return (
    <>
      {isOldRead ? null : (
        <OldAddress
          lead={lead}
          asked={asked}
          at={at}
          onRead={page.on.oldRead}
        />
      )}
      {offline ? (
        <p id={OFFLINE_WHY} className="px-1 text-meta text-muted-foreground">
          {OFFLINE}
        </p>
      ) : null}
      {isWide ? null : who}
      <Section
        id={SIGHTINGS}
        name={whatIsBelow(found)}
        {...sightings}
        items={found}
        offline={offline}
        empty={
          lead.website
            ? "Nothing yet."
            : "Nothing yet. A website lets Driftnet find more."
        }
        isOpenAtFirst={isWide}
        onMore={page.on.olderSightings}
      >
        {(one) => <Found key={one.sightingId} one={one} at={at} />}
      </Section>
      {isWide ? null : written}
      <Section
        id={HISTORY}
        name="History"
        {...events}
        offline={offline}
        empty="Nothing happened yet."
        isOpenAtFirst={isWide}
        onMore={page.on.olderEvents}
      >
        {(one) => <Happened key={one.eventId} one={one} now={at} />}
      </Section>
      {isWide ? (
        <aside
          aria-label="Beside the lead"
          className="absolute top-(--screen-top) left-full ml-(--gutter) flex w-(--side-width) flex-col gap-3 pb-6"
        >
          {who}
          {written}
        </aside>
      ) : null}
    </>
  )
}

/** The address is of one that was joined into this lead: said once. */
function OldAddress({
  lead: { joined },
  asked,
  at,
  onRead,
}: {
  lead: Lead
  asked: string
  at: number
  onRead: () => void
}) {
  const old = joined.find((one) => one.leadId === asked)
  if (!old) return null
  return (
    <section className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl bg-glass-solid py-2 pr-2 pl-4">
      <IntersectIcon
        aria-hidden="true"
        className="size-6 shrink-0 text-brand"
      />
      <div className="min-w-40 flex-1 py-1 wrap-anywhere">
        <h2 className="text-body-strong">{old.name} is part of this lead</h2>
        <p className="text-meta text-muted-foreground">
          The two were joined {ago(old.joinedAt, at)}.
        </p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        className="ml-auto"
        onClick={onRead}
      >
        OK
      </Button>
    </section>
  )
}
