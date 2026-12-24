import { Frame } from "#/components/shell/frame"
import { NotFound } from "./not-found"

/** The 404 of an unknown address, in the app's frame. A file of its own,
 *  loaded when it is needed: else every page, the sign-in page too, would
 *  bring the frame's menu, tabs and swiping along. */
export default function NotFoundPage() {
  return (
    <Frame>
      <NotFound />
    </Frame>
  )
}
