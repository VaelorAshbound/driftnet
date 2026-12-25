import { type ComponentProps, type ReactNode, useId } from "react"
import { CaretRightIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { Badge } from "#/components/ui/badge"
import { Card, CardHeader } from "#/components/ui/card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item"
import { PlaceIcon } from "./place-icon"
import { COMING, coming, MORE_GROUPS } from "./places"

/** The More page (docs/design/screens.md §1): every page that is no tab, in
 *  its group, then what is still coming. */
export function MoreHub() {
  return (
    <>
      {MORE_GROUPS.map(({ name, pages }) => (
        <Group key={name} name={name}>
          {pages.map((page) => (
            <li key={page.to}>
              <Item
                render={<Link to={page.to} />}
                // Edge to edge in the card, so focus is drawn inside the
                // row, round where the card is.
                className="rounded-none focus-visible:-outline-offset-4 focus-visible:ring-inset in-[li:last-child]:rounded-b-xl motion-safe:active:[&_svg]:scale-97"
              >
                <Label name={page.name} of={page.to} />
                <ItemActions className="text-muted-foreground">
                  <CaretRightIcon aria-hidden="true" className="size-5" />
                </ItemActions>
              </Item>
            </li>
          ))}
        </Group>
      ))}
      <Group name="Coming later">
        {COMING.map((page) => (
          <li key={page.name}>
            <Item {...coming(page.name)} className="text-muted-foreground">
              <Label name={page.name} of={page.name} />
              <ItemActions>
                <Badge variant="outline">Coming</Badge>
              </ItemActions>
            </Item>
          </li>
        ))}
      </Group>
    </>
  )
}

/** One glass panel, named by its heading, with a hairline between rows. */
function Group({ name, children }: { name: string; children: ReactNode }) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <Card className="gap-0 pb-0">
        <CardHeader>
          <h2 id={id} className="text-meta wrap-anywhere text-muted-foreground">
            {name}
          </h2>
        </CardHeader>
        {/* No bullets by an empty one: for Safari, "none" ends the list. */}
        <ul className="list-[''] divide-y">{children}</ul>
      </Card>
    </section>
  )
}

type LabelProps = { name: string } & Pick<
  ComponentProps<typeof PlaceIcon>,
  "of"
>

function Label({ name, of }: LabelProps) {
  return (
    <>
      <ItemMedia variant="icon">
        <PlaceIcon of={of} aria-hidden="true" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="line-clamp-none">{name}</ItemTitle>
      </ItemContent>
    </>
  )
}
