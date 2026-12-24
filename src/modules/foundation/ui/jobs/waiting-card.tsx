import { Card, CardContent } from "#/components/ui/card"
import { Skeleton } from "#/components/ui/skeleton"

/** Where a card of the Jobs pages will be. */
export const WaitingCard = () => (
  <Card>
    <CardContent className="flex flex-col gap-2">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-3 w-28" />
    </CardContent>
  </Card>
)
