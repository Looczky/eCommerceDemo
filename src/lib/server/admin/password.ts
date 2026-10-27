import "server-only";
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

// Colons keep this value identical in Next.js-expanded .env and dotenv scripts.
export const ADMIN_HASH_PATTERN = /^scrypt:131072:8:1:([0-9a-f]{32}):([0-9a-f]{128})$/;

async function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 131_072, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error); else resolve(key);
    });
  });
}

export async function hashAdminPassword(password: string): Promise<string> {
  if (password.length < 16 || password.length > 256) throw new Error("Use a password of 16–256 characters.");
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return `scrypt:131072:8:1:${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function verifyAdminPassword(password: string, encoded: string): Promise<boolean> {
  const match = ADMIN_HASH_PATTERN.exec(encoded);
  if (!match) return false;
  const key = await derive(password, Buffer.from(match[1], "hex"));
  return timingSafeEqual(key, Buffer.from(match[2], "hex"));
}
