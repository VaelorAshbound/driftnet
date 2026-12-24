// What a lead and a proof page's visitor will see of your details, as you
// type them (DN-22).
import { LockSimpleIcon } from "@phosphor-icons/react"
import type { ReactNode } from "react"

type Fields = Record<string, string | undefined>

const Missing = ({ children }: { children: ReactNode }) => (
  <span className="text-muted-foreground italic">{children}</span>
)

export function Preview({
  identity,
  company,
}: {
  identity: Fields
  company: Fields
}) {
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
          {identity.signature?.trim() || <Missing>No signature yet</Missing>}
        </p>
        <p className="text-meta">
          {company.teamLine || <Missing>No team line yet</Missing>}
          {company.isPastClient ? " Also a past client." : ""}
        </p>
        <p className="text-meta">
          {footer || <Missing>No postal address yet</Missing>}
        </p>
      </div>
      <h3 className="text-meta text-muted-foreground">
        The foot of a proof page
      </h3>
      <div className="flex flex-col gap-2 rounded-lg border bg-field p-3">
        <p>
          {identity.brand || <Missing>No brand yet</Missing>}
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
