import { Card } from "#/components/ui/card"
import { LoadingStatus, Skeleton } from "#/components/ui/skeleton"

/** Where the leads will be, in the shape of their rows. */
export const WaitingList = () => (
  <Card className="gap-0 divide-y py-0">
    {["w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2"].map((width, nth) => (
      <div key={nth} className="flex flex-col gap-3 px-4 pt-5 pb-4">
        <Skeleton className={`h-4 ${width}`} />
        <Skeleton className="h-3 w-1/3" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-2/5" />
      </div>
    ))}
  </Card>
)

/** Before the list's code and the leads of a page are here: with room for the
 *  views, so nothing moves when they come. The search floats over the page and
 *  needs none. */
export const WaitingScreen = () => (
  <>
    <LoadingStatus>Loading leads</LoadingStatus>
    <Skeleton className="h-15 shrink-0 rounded-xl" />
    <WaitingList />
  </>
)
