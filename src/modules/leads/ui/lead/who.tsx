// Who they are: a face, a sentence, and where they can be found.
import {
  EnvelopeSimpleIcon,
  type Icon,
  MapPinIcon,
  PhoneIcon,
  UserIcon,
} from "@phosphor-icons/react"
import type { ReactNode } from "react"
import { Card, CardContent } from "#/components/ui/card"
import { cn } from "#/lib/utils"
import type { LeadPage } from "../../contract"
import { Marks } from "../list/lead-row"
import { dayOf, linkOf, siteOf } from "../list/words"
import { Outside } from "../outside"
import { whatWeKnow } from "./what-we-know"
import { count, initials, webLink } from "./words"

/** The top bar cuts a longer one. */
const LONG = 45

export function Who({ lead, at }: { lead: LeadPage; at: number }) {
  const { name, kind, contactedAt, questions } = lead
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-4">
          <span
            aria-hidden="true"
            className={cn(
              "grid size-16 shrink-0 place-items-center bg-brand text-title text-brand-foreground",
              kind === "person" ? "rounded-full" : "rounded-xl"
            )}
          >
            {initials(name)}
          </span>
          <div className="min-w-0">
            {name.length > LONG ? (
              <p className="pb-1 text-heading wrap-anywhere">{name}</p>
            ) : null}
            <p className="text-heading text-pretty wrap-anywhere">
              {whatWeKnow(lead, at)}
            </p>
          </div>
        </div>
        <Marks lead={{ ...lead, hasQuestion: questions.length > 0 }} at={at} />
        {contactedAt ? (
          <p className="text-meta text-muted-foreground">
            In contact since {dayOf(contactedAt, at)}
          </p>
        ) : null}
        <Where lead={lead} />
      </CardContent>
    </Card>
  )
}

/** Each with its own icon, the newest that is known: from the first page of
 *  what was found, so an address can be further down only. */
function Where({ lead }: { lead: LeadPage }) {
  const found = lead.sightings.items
  const site = linkOf(lead)
  const profile = found.find((one) => one.profile)?.profile
  const email = found.find((one) => one.email)?.email
  const places = found.flatMap(({ facts }) =>
    facts.type === "place" ? [facts] : []
  )
  const others = new Set(places.flatMap((one) => one.address ?? [])).size - 1
  const place = places.find((one) => one.address) ?? places[0]
  const page = webLink(profile?.url)
  const account = profile?.name ?? profile?.account
  return (
    <ul className="flex flex-col text-meta">
      <li>
        {site ? (
          <Outside
            href={site}
            label={`${siteOf(lead)}, opens ${lead.name}’s website in a new tab`}
          >
            {siteOf(lead)}
          </Outside>
        ) : (
          <span className="flex min-h-11 items-center text-muted-foreground">
            No website yet
          </span>
        )}
      </li>
      {account ? (
        <Fact Icon={UserIcon}>
          {page ? (
            <Outside
              href={page}
              label={`${account}, opens their page in a new tab`}
            >
              {account}
            </Outside>
          ) : (
            account
          )}
        </Fact>
      ) : null}
      {email ? <Fact Icon={EnvelopeSimpleIcon}>{email}</Fact> : null}
      {place?.address ? (
        <Fact Icon={MapPinIcon}>
          {place.address}
          {others > 0 ? `, and ${count(others, "more place")}` : ""}
        </Fact>
      ) : null}
      {place?.phone ? <Fact Icon={PhoneIcon}>{place.phone}</Fact> : null}
    </ul>
  )
}

const Fact = ({ Icon, children }: { Icon: Icon; children: ReactNode }) => (
  <li className="flex min-h-8 items-center gap-2">
    <Icon aria-hidden="true" className="size-4 shrink-0 text-brand" />
    <span className="min-w-0 wrap-anywhere">{children}</span>
  </li>
)
