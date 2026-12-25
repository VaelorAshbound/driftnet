import { Button } from "#/components/ui/button"

/** In place of what didn't come. `id`: where the focus goes when it fails
 *  once more. */
export const DidNotLoad = ({
  what,
  id,
  onAgain,
}: {
  /** "Settings": the start of the sentence. */
  what: string
  id?: string
  onAgain: () => void
}) => (
  <>
    <p role="alert">{`${what} didn’t load.`}</p>
    <Button id={id} type="button" variant="secondary" onClick={onAgain}>
      Try again
    </Button>
  </>
)
