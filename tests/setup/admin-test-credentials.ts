import { randomBytes, scryptSync } from "node:crypto";

/** Ephemeral, test-only credentials. Never persist or print this value. */
export function makeAdminTestCredentials() {
  const username = `qa-${randomBytes(8).toString("hex")}`;
  const password = randomBytes(32).toString("base64url");
  const salt = randomBytes(16).toString("hex");
  const key = scryptSync(password, Buffer.from(salt, "hex"), 64, {
    N: 131_072,
    r: 8,
    p: 1,
    maxmem: 256 * 1024 * 1024,
  }).toString("hex");
  return {
    username,
    password,
    passwordHash: `scrypt:131072:8:1:${salt}:${key}`,
  };
}
