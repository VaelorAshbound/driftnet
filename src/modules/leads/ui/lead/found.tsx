// One thing that was found about a lead: what a stranger wrote, as text with
// its line breaks and never as HTML, and where to see it.
import {
  BriefcaseIcon,
  ChatTextIcon,
  HandIcon,
  type Icon,
  MapPinIcon,
  RocketLaunchIcon,
} from "@phosphor-icons/react"
import { useState } from "react"
import { Button } from "#/components/ui/button"
import { cn } from "#/lib/utils"
import type { Facts, ShownSighting } from "../../contract"
import { ago } from "../list/words"
import { Outside } from "../outside"
import { inside } from "./section"
import { cut, factsOf, webLink } from "./words"

const ICON: Record<Facts["type"], Icon> = {
  place: MapPinIcon,
  post: ChatTextIcon,
  job: BriefcaseIcon,
  launch: RocketLaunchIcon,
  "by-hand": HandIcon,
}

export function Found({ one, at }: { one: ShownSighting; at: number }) {
  const { title, text, facts, sourceName, postedAt, seenAt } = one
  const line = factsOf(facts)
  const url = webLink(one.url)
  const SourceIcon = ICON[facts.type]
  return (
    <article
      id={one.sightingId}
      tabIndex={-1}
      className={cn(inside, "flex flex-col items-start gap-1 wrap-anywhere")}
    >
      {title ? <h3 className="text-heading">{title}</h3> : null}
      {text ? <Words text={text} /> : null}
      {line ? <p className="mt-1">{line}</p> : null}
      {title || text || line ? null : (
        <p className="text-muted-foreground">Nothing written.</p>
      )}
      <div className="flex w-full flex-wrap items-center gap-x-3 text-meta text-muted-foreground">
        <span className="flex min-h-8 items-center gap-1.5">
          <SourceIcon aria-hidden="true" className="size-4 shrink-0" />
          {sourceName} · {ago(postedAt ?? seenAt, at)}
        </span>
        {url ? (
          <Outside
            href={url}
            label={`Original, on ${sourceName}, opens in a new tab`}
          >
            Original
          </Outside>
        ) : null}
      </div>
    </article>
  )
}

function Words({ text }: { text: string }) {
  const [isWhole, setWhole] = useState(false)
  const start = cut(text)
  return (
    <>
      <p className="whitespace-pre-wrap">{isWhole ? text : (start ?? text)}</p>
      {start === null ? null : (
        <Button
          type="button"
          variant="link"
          size="sm"
          className="px-0"
          aria-expanded={isWhole}
          onClick={() => setWhole(!isWhole)}
        >
          {isWhole
            ? "Show less"
            : `Show all ${text.length.toLocaleString("en")} characters`}
        </Button>
      )}
    </>
  )
}
