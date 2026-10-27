import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { AdminIdentityDto, AdminLoginRequest } from "@/contracts/admin";
import { ADMIN_LOGIN_MAX_ATTEMPTS, ADMIN_LOGIN_WINDOW_SECONDS, ADMIN_SESSION_SECONDS } from "@/contracts/admin";
import { getDb } from "@/lib/db";
import { isGuestToken } from "@/lib/server/guest";
import { object } from "@/lib/server/validation";
import { AdminError, invalidAdmin } from "./errors";
import { ADMIN_HASH_PATTERN, verifyAdminPassword } from "./password";

export const ADMIN_USERNAME_PATTERN = /^[A-Za-z0-9_.-]{1,64}$/;
const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

function configuration() {
  const username = process.env.ADMIN_USERNAME;
  const passwordHash = process.env.ADMIN_PASSWORD_HASH;
  if (!username || !ADMIN_USERNAME_PATTERN.test(username) || !passwordHash || !ADMIN_HASH_PATTERN.test(passwordHash)) return null;
  return { username, passwordHash, fingerprint: createHash("sha256").update(`${username}\0${passwordHash}`).digest("hex") };
}

export function parseAdminLogin(value: unknown): AdminLoginRequest {
  const body = object(value, ["username", "password"], "");
  if (typeof body.username !== "string" || !ADMIN_USERNAME_PATTERN.test(body.username.trim())) invalidAdmin("username", "Enter a valid username.");
  if (typeof body.password !== "string" || body.password.length < 1 || body.password.length > 256) invalidAdmin("password", "Enter a password of at most 256 characters.");
  return { username: body.username.trim(), password: body.password };
}

export async function getAdminIdentity(rawToken: string | undefined): Promise<AdminIdentityDto | null> {
  const config = configuration();
  if (!config || !isGuestToken(rawToken)) return null;
  const session = await getDb().adminSession.findFirst({ where: { tokenHash: tokenHash(rawToken), credentialFingerprint: config.fingerprint, expiresAt: { gt: new Date() } }, select: { expiresAt: true } });
  return session ? { username: config.username, expiresAt: session.expiresAt.toISOString() } : null;
}

export async function requireAdminSession(rawToken: string | undefined): Promise<AdminIdentityDto> {
  const identity = await getAdminIdentity(rawToken);
  if (!identity) throw new AdminError("ADMIN_UNAUTHORIZED", "Please sign in to the admin panel.");
  return identity;
}

async function claimLoginAttempt(): Promise<void> {
  const result = await getDb().$transaction(async (tx) => {
    const now = new Date();
    await tx.$executeRaw`INSERT INTO "AdminLoginThrottle" ("id", "windowStartedAt", "attempts") VALUES ('admin-login', ${now}, 0) ON CONFLICT ("id") DO NOTHING`;
    const [row] = await tx.$queryRaw<Array<{ windowStartedAt: Date; attempts: number; blockedUntil: Date | null }>>`SELECT "windowStartedAt", "attempts", "blockedUntil" FROM "AdminLoginThrottle" WHERE "id" = 'admin-login' FOR UPDATE`;
    const end = new Date(row.windowStartedAt.getTime() + ADMIN_LOGIN_WINDOW_SECONDS * 1000);
    if (end <= now) {
      await tx.adminLoginThrottle.update({ where: { id: "admin-login" }, data: { windowStartedAt: now, attempts: 1, blockedUntil: null } });
      return { allowed: true, retryAfter: 0 };
    }
    if (row.attempts >= ADMIN_LOGIN_MAX_ATTEMPTS || (row.blockedUntil && row.blockedUntil > now)) {
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 1000)) };
    }
    const attempts = row.attempts + 1;
    await tx.adminLoginThrottle.update({ where: { id: "admin-login" }, data: { attempts, blockedUntil: attempts === ADMIN_LOGIN_MAX_ATTEMPTS ? end : null } });
    return { allowed: true, retryAfter: 0 };
  });
  if (!result.allowed) throw new AdminError("TOO_MANY_ATTEMPTS", "Too many sign-in attempts. Please try again later.", undefined, result.retryAfter);
}

export async function loginAdmin(request: AdminLoginRequest, previousToken?: string): Promise<{ token: string; admin: AdminIdentityDto }> {
  const body = parseAdminLogin(request);
  const config = configuration();
  if (!config) throw new AdminError("SERVICE_UNAVAILABLE", "Admin sign-in is unavailable.");
  await claimLoginAttempt();
  const validPassword = await verifyAdminPassword(body.password, config.passwordHash);
  const validUsername = timingSafeEqual(createHash("sha256").update(body.username).digest(), createHash("sha256").update(config.username).digest());
  if (!validPassword || !validUsername) throw new AdminError("INVALID_CREDENTIALS", "Invalid username or password.");
  const token = randomBytes(32).toString("base64url");
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + ADMIN_SESSION_SECONDS * 1000);
  await getDb().$transaction(async (tx) => {
    await tx.adminSession.deleteMany({ where: { OR: [{ expiresAt: { lte: createdAt } }, { credentialFingerprint: { not: config.fingerprint } }] } });
    if (isGuestToken(previousToken)) await tx.adminSession.deleteMany({ where: { tokenHash: tokenHash(previousToken) } });
    await tx.adminSession.create({ data: { tokenHash: tokenHash(token), credentialFingerprint: config.fingerprint, createdAt, expiresAt } });
    await tx.adminLoginThrottle.update({ where: { id: "admin-login" }, data: { attempts: 0, windowStartedAt: createdAt, blockedUntil: null } });
  });
  return { token, admin: { username: config.username, expiresAt: expiresAt.toISOString() } };
}

async function revokePresentedAdminToken(rawToken: string | undefined): Promise<void> {
  if (isGuestToken(rawToken)) await getDb().adminSession.deleteMany({ where: { tokenHash: tokenHash(rawToken) } });
}

export async function logoutAdmin(rawToken: string | undefined): Promise<void> {
  await requireAdminSession(rawToken);
  await revokePresentedAdminToken(rawToken);
}
