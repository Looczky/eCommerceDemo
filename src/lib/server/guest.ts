import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { ApiError } from "./errors";

export function isGuestToken(value: string | undefined): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value) && Buffer.from(value, "base64url").length === 32 && Buffer.from(value, "base64url").toString("base64url") === value;
}

export function createGuestToken(): string {
  return randomBytes(32).toString("base64url");
}

export function guestHash(value: string | undefined): string | null {
  return isGuestToken(value) ? createHash("sha256").update(value).digest("hex") : null;
}

// Public comparison marker, deliberately distinct from both bearer token and owner hash.
export function checkoutSessionMarker(value: string | undefined): string | null {
  return isGuestToken(value) ? createHash("sha256").update("demo-checkout-session:v1:").update(value).digest("hex") : null;
}

export function assertCheckoutSession(value: string | undefined, marker: string | null): void {
  // Explicit API callers may omit the marker; browser recovery always supplies it.
  if (marker === null) return;
  if (!/^[0-9a-f]{64}$/.test(marker) || checkoutSessionMarker(value) !== marker) {
    throw new ApiError("SESSION_REQUIRED", "Your checkout identity is missing or changed. Do not resubmit this purchase under a new identity.");
  }
}

export function requireGuestHash(value: string | undefined): string {
  const hash = guestHash(value);
  if (!hash) throw new ApiError("SESSION_REQUIRED", "Your checkout session is unavailable. Do not retry an uncertain purchase with a new session.");
  return hash;
}
