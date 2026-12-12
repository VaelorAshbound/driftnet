import { createHash, createHmac } from "node:crypto"
import { describe, expect, test } from "vite-plus/test"
import { scramVerifier } from "./scram.ts"

// RFC 7677 section 3: the SCRAM-SHA-256 example exchange for password
// "pencil". A verifier is right when the server it describes would accept
// that client proof and send that server signature.
const RFC = {
  password: "pencil",
  salt: Buffer.from("W22ZaJ0SNY7soEsUEjb6gQ==", "base64"),
  authMessage: [
    "n=user,r=rOprNGfwEbeRWgbNEkqO",
    "r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0,s=W22ZaJ0SNY7soEsUEjb6gQ==,i=4096",
    "c=biws,r=rOprNGfwEbeRWgbNEkqO%hvYDpWUa2RaTCAfuxFIlj)hNlF$k0",
  ].join(","),
  clientProof: "dHzbZapWIk4jUhN+Ute9ytag9zjfMHgsqmmiz7AndVQ=",
  serverSignature: "6rriTRBi23WpRR/wtup+mMhUZUn/dB5nLTJRsjl95G4=",
}

const parse = (verifier: string) => {
  const match =
    /^SCRAM-SHA-256\$(\d+):([^$]+)\$([A-Za-z0-9+/=]+):([A-Za-z0-9+/=]+)$/.exec(
      verifier
    )
  if (!match) throw new Error("not a SCRAM-SHA-256 verifier")
  const [, iterations, salt, storedKey, serverKey] = match
  return {
    iterations: Number(iterations),
    salt: Buffer.from(salt ?? "", "base64"),
    storedKey: Buffer.from(storedKey ?? "", "base64"),
    serverKey: Buffer.from(serverKey ?? "", "base64"),
  }
}

describe("scramVerifier: what Postgres stores for a password", () => {
  test("matches the RFC 7677 example exchange", () => {
    const v = parse(scramVerifier(RFC.password, RFC.salt, 4096))
    expect(v.iterations).toBe(4096)
    expect(v.salt).toEqual(RFC.salt)

    const serverSignature = createHmac("sha256", v.serverKey)
      .update(RFC.authMessage)
      .digest("base64")
    expect(serverSignature).toBe(RFC.serverSignature)

    const signature = createHmac("sha256", v.storedKey)
      .update(RFC.authMessage)
      .digest()
    const proof = Buffer.from(RFC.clientProof, "base64")
    const clientKey = Buffer.alloc(proof.length)
    for (let i = 0; i < proof.length; i++) {
      clientKey[i] = (proof[i] ?? 0) ^ (signature[i] ?? 0)
    }
    expect(createHash("sha256").update(clientKey).digest()).toEqual(v.storedKey)
  })

  test("a new random salt each time, 16 bytes, 4096 iterations by default", () => {
    const a = parse(scramVerifier("same password"))
    const b = parse(scramVerifier("same password"))
    expect(a.salt).toHaveLength(16)
    expect(a.iterations).toBe(4096)
    expect(a.salt).not.toEqual(b.salt)
  })

  test("never contains the password", () => {
    expect(scramVerifier("hunter2-secret")).not.toContain("hunter2")
  })
})
