import { type ReactNode, useId } from "react"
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
import { COMING, MORE_GROUPS } from "./places"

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
                <Label {...page} />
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
            <Item className="text-muted-foreground">
              <Label {...page} />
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

type Place =
  | (typeof MORE_GROUPS)[number]["pages"][number]
  | (typeof COMING)[number]

function Label({ name, Icon }: Place) {
  return (
    <>
      <ItemMedia variant="icon">
        <Icon aria-hidden="true" />
      </ItemMedia>
      <ItemContent>
        <ItemTitle className="line-clamp-none">{name}</ItemTitle>
      </ItemContent>
    </>
  )
}
