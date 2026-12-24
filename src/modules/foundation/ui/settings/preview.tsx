// What a lead and a proof page's visitor will see of your details, as you
// type them (DN-22).
import { CaretDownIcon, LockSimpleIcon } from "@phosphor-icons/react"
import { useSelector } from "@tanstack/react-form"
import { useSyncExternalStore } from "react"
import { Card, CardContent, CardHeader } from "#/components/ui/card"
import { focusRing } from "#/components/ui/control-states"
import { cn } from "#/lib/utils"
import { type Draft, draftOf } from "./draft"
import type { SectionPage } from "./section-page"
import type { SectionId } from "./section-titles"

type Fields = Record<string, string | undefined>

type Seen = {
  identity: Fields
  company: Fields
  /** What is saved of the other sections came. */
  isKnown: boolean
}

function Preview({ identity, company, isKnown }: Seen) {
  const missing = (what: string) => (
    <span className="text-muted-foreground italic">
      {isKnown ? `No ${what} yet` : `The ${what} isn’t here yet`}
    </span>
  )
  const { street, town, postcode, country, registeredName } = company
  const address = [street, town, postcode, country].filter(Boolean).join(", ")
  const footer = [registeredName, address].filter(Boolean).join(" · ")
  const portfolio = identity.portfolioUrl?.replace(/^https?:\/\//i, "")
  return (
    <div className="flex flex-col gap-3 wrap-anywhere">
      <h3 className="text-meta text-muted-foreground">
        The end of every email
      </h3>
      <div className="flex flex-col gap-2 rounded-lg border bg-field p-3">
        <p className="whitespace-pre-line">
          {identity.signature?.trim() || missing("signature")}
        </p>
        <p className="text-meta">
          {company.teamLine || missing("team line")}
          {company.isPastClient ? " Also a past client." : ""}
        </p>
        <p className="text-meta">{footer || missing("postal address")}</p>
      </div>
      <h3 className="text-meta text-muted-foreground">
        The foot of a proof page
      </h3>
      <div className="flex flex-col gap-2 rounded-lg border bg-field p-3">
        <p>
          {identity.brand || missing("brand")}
          {portfolio ? ` · ${portfolio}` : ""}
        </p>
        <p className="text-meta">{footer}</p>
      </div>
      <p className="flex items-start gap-2 text-meta text-muted-foreground">
        <LockSimpleIcon aria-hidden="true" className="size-5 shrink-0" />
        Your legal name never appears in either.
      </p>
    </div>
  )
}

/** The sections whose details others see, and the one they never do. */
const SEEN: SectionId[] = ["identity", "company", "legal"]

/** What is typed here, and what is saved of the other sections. */
function useSeen(page: SectionPage) {
  const typed = useSelector(page.form.store, (form) => form.values)
  const { settings } = useSyncExternalStore(
    page.list.subscribe,
    page.list.state,
    page.list.state
  )
  const of = (id: "identity" | "company"): Draft["fields"] =>
    page.id === id
      ? typed.fields
      : draftOf(id, settings?.[id].value ?? null).fields
  return {
    identity: of("identity"),
    company: of("company"),
    isKnown: settings !== null,
  }
}

/** On a phone: folded, under the fields. */
export function Fold({ page }: { page: SectionPage }) {
  const seen = useSeen(page)
  if (!SEEN.includes(page.id)) return null
  return (
    <details className="group/fold lg:hidden">
      <summary
        className={cn(
          focusRing,
          "flex min-h-11 cursor-pointer items-center justify-between rounded-lg text-body-strong text-brand"
        )}
      >
        <h2>Preview</h2>
        <CaretDownIcon
          aria-hidden="true"
          className="size-5 transition-transform duration-200 ease-out group-open/fold:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <Preview {...seen} />
    </details>
  )
}

/** On a wide screen: the side column (app.css, Columns). It stays in sight
 *  as the form scrolls. */
export function Beside({ page }: { page: SectionPage }) {
  const seen = useSeen(page)
  if (!SEEN.includes(page.id)) return null
  return (
    <section
      aria-labelledby="preview-title"
      className="absolute top-(--screen-top) bottom-(--screen-bottom) left-full ml-(--gutter) hidden w-(--side-width) lg:block"
    >
      <Card className="sticky top-(--screen-top)">
        <CardHeader>
          <h2 id="preview-title" className="text-heading">
            Preview
          </h2>
        </CardHeader>
        <CardContent>
          <Preview {...seen} />
        </CardContent>
      </Card>
    </section>
  )
}
