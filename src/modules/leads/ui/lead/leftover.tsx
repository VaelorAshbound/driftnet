// The lead is gone, and there are words that weren't saved (DN-74): nothing
// typed is lost by that.
import { CheckIcon, CopyIcon } from "@phosphor-icons/react"
import { useState } from "react"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { Discard } from "./discard"
import type { LeadPage } from "./lead-page"
import { notesOf } from "./notes"

/** As they were when the lead went: nothing can change them any more. */
export function wordsOf(page: LeadPage) {
  const words = notesOf(page).leftover()
  const copied = new Set<string>()
  return {
    words,
    isUnsaved: () => copied.size < new Set(words).size,
    copy: (text: string): Promise<Copy> =>
      navigator.clipboard.writeText(text).then(
        () => {
          copied.add(text)
          return "done"
        },
        () => "failed"
      ),
  }
}
type Copy = "done" | "failed"

export function Leftover({ page }: { page: LeadPage }) {
  const [{ words, copy, isUnsaved }] = useState(() => wordsOf(page))
  if (words.length === 0) return null
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-heading">What you wrote isn’t saved</h2>
        {words.map((text, at) => (
          <Words key={at} text={text} onCopy={copy} />
        ))}
        <Discard
          title="Leave without what you wrote?"
          text="You haven’t copied it, and it isn’t saved."
          stay="Stay"
          hasWords={isUnsaved}
        />
      </CardContent>
    </Card>
  )
}

function Words({
  text,
  onCopy,
}: {
  text: string
  onCopy: (text: string) => Promise<Copy>
}) {
  const [copy, setCopy] = useState<Copy>()
  return (
    <div className="flex flex-col gap-2">
      <p className="whitespace-pre-wrap wrap-anywhere select-text">{text}</p>
      <div className="flex items-center justify-end gap-3">
        <output className="text-meta text-muted-foreground">
          {copy === "failed"
            ? "That didn’t work here. Select the words and copy them."
            : ""}
        </output>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => void onCopy(text).then(setCopy)}
        >
          {copy === "done" ? (
            <CheckIcon aria-hidden="true" />
          ) : (
            <CopyIcon aria-hidden="true" />
          )}
          {copy === "done" ? "Copied" : "Copy"}
        </Button>
      </div>
    </div>
  )
}
