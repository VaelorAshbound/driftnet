import { FingerprintIcon } from "@phosphor-icons/react"

// Where the finger goes while the device asks for it (DN-18). A phone has its
// reader in the lower part of the screen: there the fingerprint waits on that
// very spot, as the ring on the lock screen does, and the thumb is right
// already when the scan starts. Anywhere else it stands in the card. Drawings
// only: the words are the card's.

/** In the card, on a device without a reader in its screen. */
export const FingerInCard = () => (
  <FingerprintIcon
    aria-hidden="true"
    data-slot="finger-in-card"
    className="size-14 self-center text-brand motion-safe:animate-pulse thumb-reader:hidden"
  />
)

/** Over the page, never inside the card: glass would hold it there. */
export const FingerSpot = () => (
  <div
    aria-hidden="true"
    data-slot="finger-spot"
    // The middle of the owner's reader is 209px above the bottom of the
    // screen: the 20px of the gesture bar (docs/device-xiaomi-17-ultra.md),
    // then 189. The circle is 72 wide, half of it below that. Over a dialog's
    // scrim it is solid: there the brand colour is too faint on glass.
    className="glass under-scrim:bg-(--glass-solid) after-scrim:bg-(--glass-solid) fixed bottom-[calc(153px+env(safe-area-inset-bottom))] left-1/2 z-50 hidden size-18 -translate-x-1/2 items-center justify-center rounded-full thumb-reader:flex"
  >
    <FingerprintIcon className="size-11 text-brand motion-safe:animate-pulse" />
  </div>
)
