import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto"

// The SCRAM-SHA-256 verifier Postgres stores for a password (RFC 5802 and
// 7677, the format psql's \password sends). `CREATE ROLE … PASSWORD '<this>'`
// sets the password without the password itself ever reaching the server, so
// it can't land in a statement log or pg_stat_statements.
export function scramVerifier(
  password: string,
  salt: Buffer = randomBytes(16),
  iterations = 4096
): string {
  const salted = pbkdf2Sync(password, salt, iterations, 32, "sha256")
  const hmac = (key: Buffer, text: string) =>
    createHmac("sha256", key).update(text).digest()
  const storedKey = createHash("sha256")
    .update(hmac(salted, "Client Key"))
    .digest("base64")
  const serverKey = hmac(salted, "Server Key").toString("base64")
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey}:${serverKey}`
}
