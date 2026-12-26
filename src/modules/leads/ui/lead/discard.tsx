import { useBlocker } from "@tanstack/react-router"
import { useEffect } from "react"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "#/components/ui/alert-dialog"
import { Button } from "#/components/ui/button"
import { staysFor, unlessGoing } from "#/modules/foundation/client"

/** Cancel, or leaving the page, would lose what was written. The browser asks
 *  in its own words when you close or reload the page. */
export function Discard({
  title,
  text,
  stay = "Keep writing",
  hasWords,
  isAsking = false,
  onKeep,
  onDiscard,
}: {
  title: string
  text: string
  stay?: string
  /** The same function every time. */
  hasWords: () => boolean
  /** Cancel asked. */
  isAsking?: boolean
  onKeep?: () => void
  onDiscard?: () => void
}) {
  const { status, proceed, reset } = useBlocker({
    shouldBlockFn: hasWords,
    enableBeforeUnload: unlessGoing(hasWords),
    withResolver: true,
  })
  useEffect(() => staysFor(hasWords), [hasWords])
  const isLeaving = status === "blocked"
  return (
    <AlertDialog
      open={isLeaving || isAsking}
      onOpenChange={isLeaving ? reset : onKeep}
    >
      <AlertDialogContent className="bg-glass-solid backdrop-filter-none">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          {/* First, so it has the focus: Enter loses nothing. */}
          <AlertDialogCancel>{stay}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            onClick={isLeaving ? proceed : onDiscard}
          >
            Discard
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
