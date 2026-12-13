// The VAPID identity of Driftnet's Web Push (DN-9, ADR 0001). The public key
// is public: browsers get it as applicationServerKey, and push services check
// each message's signature against it. Its private half is the Worker secret
// VAPID_PRIVATE_KEY. Changing the pair voids every subscription.

/** The raw P-256 public point, base64url (scripts/vapid-keys.ts made it). */
export const VAPID_PUBLIC_KEY =
  "BKvv2dSlhCuvMM_EJyv33WPgGvrwr-nUM4FVF_dNSKUsmsrzSENoPmitu7vL2ffvaOfuhzdRj2akmB5txzRRz0g"

/** Who sends (RFC 8292 `sub`): a URL, so no email address is published. */
export const VAPID_SUBJECT = "https://app.runtimedrift.dev"
