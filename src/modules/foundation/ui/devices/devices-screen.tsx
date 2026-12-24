import AccountCards from "./account-cards"
import { PasskeysCard } from "./passkeys-card"

/** All of Sign-in and devices. The page loads it after itself
 *  (.size-limit.mjs), and in one go: no card shows before the others. */
export default function DevicesScreen() {
  return (
    <AccountCards>
      <PasskeysCard />
    </AccountCards>
  )
}
