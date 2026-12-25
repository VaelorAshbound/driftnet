import { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react"
import { WifiHighIcon, WifiSlashIcon } from "@phosphor-icons/react"
import { useLocation } from "@tanstack/react-router"
import { Alert, AlertAction, AlertTitle } from "#/components/ui/alert"
import { Button } from "#/components/ui/button"
import { whenLoaded } from "#/lib/when-loaded"
import { connection } from "#/modules/foundation/ui/connection"
import { kept } from "#/modules/foundation/ui/kept"
import { focusScreen } from "./focus"
import { pressRefresh } from "./refresh"

type Props = {
  of?: typeof connection
  /** The screen says itself that it is offline, with what it shows (Jobs). */
  isSaid?: boolean
}

const useConnection = (of: typeof connection) =>
  useSyncExternalStore(of.subscribe, of.state, of.first)

const fadesIn =
  "transition-opacity duration-(--duration-base) starting:opacity-0"

/** It goes when the connection comes back. Focus on it goes to the screen's
 *  name then, not nowhere. */
function TryNow() {
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const mine = button.current
    return () => {
      if (mine && document.activeElement === mine) focusScreen(document)
    }
  }, [])
  return (
    <Button
      ref={button}
      type="button"
      variant="ghost"
      size="sm"
      onClick={pressRefresh}
    >
      Try now
    </Button>
  )
}

const LOST = {
  offline: "Offline.",
  silent: "Driftnet doesn’t answer.",
}

/**
 * Above what a screen shows, without a connection (docs/design/screens.md,
 * Offline): how old it is, and a way to try again. In its column, so that it
 * never lies over what you read.
 */
export function OfflineBar({ of = connection, isSaid = false }: Props) {
  const { is, loadedAt } = useConnection(of)
  if (is === "online" || (isSaid && is === "offline")) return null
  if (is === "back")
    return (
      <Alert role={undefined} className={fadesIn}>
        <WifiHighIcon aria-hidden="true" />
        <AlertTitle>Back online.</AlertTitle>
      </Alert>
    )
  return (
    <Alert role={undefined} className={fadesIn}>
      <WifiSlashIcon aria-hidden="true" />
      <p className="self-center">
        <strong className="text-body-strong">{LOST[is]}</strong>{" "}
        {loadedAt === null
          ? "Changes need a connection."
          : `Showing what was loaded ${whenLoaded(loadedAt)}.`}
      </p>
      <AlertAction>
        <TryNow />
      </AlertAction>
    </Alert>
  )
}

const SAYS = {
  online: "",
  offline: "You’re offline. What was loaded can still be read.",
  silent: "Driftnet doesn’t answer. What was loaded can still be read.",
  back: "Back online.",
}

/** The same for a screen reader, once: the bar is drawn anew on each screen.
 *  Not a status, for the reason in refresh-button.tsx. */
export function OfflineSays({ of = connection }: Props) {
  const { is } = useConnection(of)
  const { pathname } = useLocation()
  useEffect(() => {
    of.look()
    void kept.keepPages([pathname])
  }, [of, pathname])
  return (
    <span data-slot="offline-says" aria-live="polite" className="sr-only">
      {SAYS[is]}
    </span>
  )
}
