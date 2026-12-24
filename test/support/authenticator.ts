// A phone's passkeys, in software: what a browser would send to the server
// for a fingerprint (WebAuthn level 3, ES256). For tests of the server; the
// browser's own part is in e2e/passkey.spec.ts.
import {
  createHash,
  generateKeyPairSync,
  randomBytes,
  sign,
  type KeyObject,
} from "node:crypto"
import { ORIGIN } from "./sign-in.ts"

const sha256 = (data: string | Buffer) =>
  createHash("sha256").update(data).digest()
const b64 = (data: Buffer | string) => Buffer.from(data).toString("base64url")

const PRESENT = 0x01
const VERIFIED = 0x04
const HAS_KEY = 0x40

/** The public key as a COSE map: EC2, ES256, P-256, x, y. */
function coseKey(publicKey: KeyObject): Buffer {
  const { x = "", y = "" } = publicKey.export({ format: "jwk" })
  return Buffer.concat([
    Buffer.from("a5010203262001215820", "hex"),
    Buffer.from(x, "base64url"),
    Buffer.from("225820", "hex"),
    Buffer.from(y, "base64url"),
  ])
}

/** `{ fmt: "none", attStmt: {}, authData }` in CBOR. */
function attestation(authData: Buffer): Buffer {
  const size = Buffer.alloc(2)
  size.writeUInt16BE(authData.length)
  const text = (words: string) =>
    Buffer.concat([Buffer.from([0x60 | words.length]), Buffer.from(words)])
  return Buffer.concat([
    Buffer.from([0xa3]),
    text("fmt"),
    text("none"),
    text("attStmt"),
    Buffer.from([0xa0]),
    text("authData"),
    Buffer.from([0x59]),
    size,
    authData,
  ])
}

export type How = {
  /** False: the key was touched, but nobody's finger or PIN was checked. */
  verified?: boolean
  origin?: string
  rpId?: string
}

/** `credentialId`: another's, to pretend to be it. */
export function authenticator(credentialId = b64(randomBytes(16))) {
  const { publicKey, privateKey } = generateKeyPairSync("ec", {
    namedCurve: "P-256",
  })
  let counter = 0

  const clientData = (type: string, challenge: string, origin: string) =>
    Buffer.from(JSON.stringify({ type, challenge, origin, crossOrigin: false }))
  const authData = (flags: number, { verified = true, rpId }: How) => {
    counter += 1
    const count = Buffer.alloc(4)
    count.writeUInt32BE(counter)
    return Buffer.concat([
      sha256(rpId ?? new URL(ORIGIN).hostname),
      Buffer.from([flags | PRESENT | (verified ? VERIFIED : 0)]),
      count,
    ])
  }
  const answer = (response: object) => ({
    id: credentialId,
    rawId: credentialId,
    type: "public-key",
    clientExtensionResults: {},
    response,
  })

  return {
    credentialId,
    /** `navigator.credentials.create()` */
    create({ challenge }: { challenge: string }, how: How = {}) {
      const { origin = ORIGIN } = how
      const size = Buffer.alloc(2)
      const rawId = Buffer.from(credentialId, "base64url")
      size.writeUInt16BE(rawId.length)
      const data = Buffer.concat([
        authData(HAS_KEY, how),
        Buffer.alloc(16),
        size,
        rawId,
        coseKey(publicKey),
      ])
      return answer({
        clientDataJSON: b64(clientData("webauthn.create", challenge, origin)),
        attestationObject: b64(attestation(data)),
        transports: ["internal", "hybrid"],
      })
    },
    /** `navigator.credentials.get()` */
    get({ challenge }: { challenge: string }, how: How = {}) {
      const { origin = ORIGIN } = how
      const client = clientData("webauthn.get", challenge, origin)
      const data = authData(0, how)
      const signed = Buffer.concat([data, sha256(client)])
      return answer({
        clientDataJSON: b64(client),
        authenticatorData: b64(data),
        signature: b64(sign("sha256", signed, privateKey)),
      })
    },
  }
}
