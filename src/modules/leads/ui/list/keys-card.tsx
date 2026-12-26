import { useEffect, useRef, useSyncExternalStore } from "react"
import { Button } from "#/components/ui/button"
import { Card, CardContent } from "#/components/ui/card"
import { keys, KEYS, listenForKeys } from "./keys"
import type { LeadsPage } from "./leads-page"

/** The keys of the list, beside it, and the way to turn them off. */
export function Keys({
  page,
  peeked,
}: {
  page: LeadsPage
  peeked: string | undefined
}) {
  const isOn = useSyncExternalStore(keys.subscribe, keys.isOn, () => true)
  const now = useRef(peeked)
  useEffect(() => {
    now.current = peeked
  }, [peeked])
  useEffect(() => {
    if (isOn) return listenForKeys(window, page, now)
  }, [page, isOn])
  return (
    <Card>
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-heading">Keys</h2>
        {isOn ? (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-meta">
            {KEYS.map(([key, does]) => (
              <div key={key} className="flex items-center gap-2">
                <dt>
                  <kbd className="grid h-6 min-w-6 place-items-center px-1 rounded-sm border border-input bg-field font-sans text-badge">
                    {key}
                  </kbd>
                </dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <Button type="button" variant="outline" size="sm" onClick={keys.flip}>
          {isOn ? "Turn keys off" : "Turn keys on"}
        </Button>
      </CardContent>
    </Card>
  )
}
