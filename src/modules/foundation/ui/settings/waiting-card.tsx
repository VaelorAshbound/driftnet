import { Card, CardContent } from "#/components/ui/card"
import { Skeleton } from "#/components/ui/skeleton"

/** Where the sections, or one section's fields, will be. */
export const WaitingCard = () => (
  <Card>
    <CardContent className="flex flex-col gap-6">
      {["w-24", "w-32", "w-28", "w-20"].map((width) => (
        <div key={width} className="flex flex-col gap-2">
          <Skeleton className={`h-4 ${width}`} />
          <Skeleton className="h-3 w-3/4" />
        </div>
      ))}
    </CardContent>
  </Card>
)
