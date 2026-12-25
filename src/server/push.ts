import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from "#/lib/vapid"
import { type PushSender, sendPush } from "#/modules/foundation"

/** Sends with this app's keys. `privateKey`: VAPID_PRIVATE_KEY (env.ts). */
export const pushSender =
  (
    privateKey: string | undefined,
    publicKey: string = VAPID_PUBLIC_KEY
  ): PushSender =>
  async (subscription, payload, options) => {
    // The log has only the name of what went wrong (push/deliver.ts).
    if (!privateKey)
      throw Object.assign(new Error("VAPID_PRIVATE_KEY is not set"), {
        name: "PushKeyMissing",
      })
    const keys = { subject: VAPID_SUBJECT, publicKey, privateKey }
    return sendPush(subscription, payload, keys, options)
  }
