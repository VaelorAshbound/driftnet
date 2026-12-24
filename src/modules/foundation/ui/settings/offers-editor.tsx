// The offers that drafts quote from (DN-22): a list you add to, order and
// take from.
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react"
import { useSelector } from "@tanstack/react-form"
import { Button } from "#/components/ui/button"
import { cn } from "#/lib/utils"
import { isFull } from "./checks"
import type { OfferDraft } from "./draft"
import { SettingsField } from "./fields"
import { ADD, idOf, type SectionPage } from "./section-page"
import { OFFER_FIELDS } from "./sections"

export function OffersEditor({ page }: { page: SectionPage }) {
  const values = useSelector(page.form.store, (state) => state.values)
  const { offers } = values
  return (
    <>
      {offers.length === 0 ? (
        <p>No offers yet. Drafts can’t name a price until there is one.</p>
      ) : (
        <ul
          aria-label="Offers"
          className="-mx-(--card-spacing) list-[''] divide-y border-b"
        >
          {offers.map((offer, at) => (
            <li
              key={offer.offerId}
              className="px-(--card-spacing) py-5 first:pt-0"
            >
              {offer.isRemoved ? (
                <Removed {...{ page, offer }} />
              ) : (
                <Offer
                  {...{ page, offer, at }}
                  isLast={at === offers.length - 1}
                />
              )}
            </li>
          ))}
        </ul>
      )}
      <Button
        id={ADD}
        type="button"
        variant="secondary"
        className="w-full sm:w-fit"
        disabled={isFull(values)}
        focusableWhenDisabled
        onClick={page.add}
      >
        <PlusIcon aria-hidden="true" />
        Add an offer
      </Button>
    </>
  )
}

const calledOf = ({ name }: OfferDraft) => name.trim() || "the new offer"

function Offer({
  page,
  offer,
  at,
  isLast,
}: {
  page: SectionPage
  offer: OfferDraft
  at: number
  isLast: boolean
}) {
  const { offerId } = offer
  const called = calledOf(offer)
  return (
    <fieldset className="flex min-w-0 flex-col gap-4">
      <legend className="sr-only">{offer.name.trim() || "New offer"}</legend>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4">
        {OFFER_FIELDS.map((spec) => (
          <div
            key={spec.key}
            className={cn("min-w-0", spec.key === "name" && "col-span-2")}
          >
            <SettingsField
              page={page}
              name={`offers[${at}].${spec.key}`}
              spec={spec}
            />
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          id={idOf.up(offerId)}
          type="button"
          size="icon-sm"
          variant="secondary"
          aria-label={`Move ${called} up`}
          disabled={at === 0}
          focusableWhenDisabled
          value={offerId}
          onClick={page.on.up}
        >
          <ArrowUpIcon aria-hidden="true" />
        </Button>
        <Button
          id={idOf.down(offerId)}
          type="button"
          size="icon-sm"
          variant="secondary"
          aria-label={`Move ${called} down`}
          disabled={isLast}
          focusableWhenDisabled
          value={offerId}
          onClick={page.on.down}
        >
          <ArrowDownIcon aria-hidden="true" />
        </Button>
        <Button
          id={idOf.remove(offerId)}
          type="button"
          size="sm"
          variant="secondary"
          className="ml-auto"
          aria-label={`Remove ${called}`}
          value={offerId}
          onClick={page.on.remove}
        >
          <TrashIcon aria-hidden="true" />
          Remove
        </Button>
      </div>
    </fieldset>
  )
}

function Removed({ page, offer }: { page: SectionPage; offer: OfferDraft }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="min-w-0 wrap-anywhere text-muted-foreground">
        {offer.name.trim() || "New offer"} removed
      </p>
      <Button
        id={idOf.undo(offer.offerId)}
        type="button"
        size="sm"
        variant="secondary"
        aria-label={`Undo, keep ${calledOf(offer)}`}
        value={offer.offerId}
        onClick={page.on.undo}
      >
        Undo
      </Button>
    </div>
  )
}
