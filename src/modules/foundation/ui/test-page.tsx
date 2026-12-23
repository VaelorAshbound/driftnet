import type { ReactNode } from "react"
import { Card, CardContent } from "#/components/ui/card"

/**
 * The two test pages, /dev/device and /spike/push (DN-23 removes the last):
 * outside the app's frame, on one glass card, as text never sits straight
 * on the wallpaper (tokens.md rule 4; it measured 4.7:1 at night there).
 * The main column is 600px; the body's safe-area margins are the gutter.
 * Their tags are bare: the look of text comes from here.
 */
export function TestPage({ children }: { children: ReactNode }) {
  return (
    <main>
      <Card className="mx-auto max-w-[600px]">
        <CardContent className="flex flex-col gap-4 [&_dd]:wrap-anywhere [&_dl]:divide-y [&_dl>div]:py-2 [&_dt]:text-meta [&_dt]:text-muted-foreground [&_h1]:text-title [&_h2]:text-heading [&_label]:text-meta [&_label]:text-muted-foreground [&_section]:flex [&_section]:flex-col [&_section]:gap-2">
          {children}
        </CardContent>
      </Card>
    </main>
  )
}
