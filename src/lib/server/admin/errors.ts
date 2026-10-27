import "server-only";
import type { AdminErrorCode, AdminErrorResponse } from "@/contracts/admin";
import type { FieldErrors } from "@/contracts/errors";
import { ApiError, isTransientDatabaseError } from "@/lib/server/errors";

const STATUS: Record<AdminErrorCode, number> = {
  VALIDATION_ERROR: 400, FORBIDDEN: 403, UNSUPPORTED_MEDIA_TYPE: 415, PAYLOAD_TOO_LARGE: 413,
  INTERNAL_ERROR: 500, SERVICE_UNAVAILABLE: 503, ADMIN_UNAUTHORIZED: 401,
  INVALID_CREDENTIALS: 401, TOO_MANY_ATTEMPTS: 429, ORDER_NOT_FOUND: 404,
};

export class AdminError extends Error {
  readonly status: number;
  constructor(readonly code: AdminErrorCode, message: string, readonly fieldErrors?: FieldErrors, readonly retryAfter?: number) {
    super(message);
    this.name = "AdminError";
    this.status = STATUS[code];
  }
}

export function invalidAdmin(field: string, message: string): never {
  throw new AdminError("VALIDATION_ERROR", "Check the submitted values.", { [field]: [message] });
}

export function adminErrorResponse(error: unknown): Response {
  let safe: AdminError;
  if (error instanceof AdminError) safe = error;
  else if (error instanceof ApiError && error.code in STATUS) safe = new AdminError(error.code as AdminErrorCode, error.message, error.fieldErrors);
  else if (isTransientDatabaseError(error)) safe = new AdminError("SERVICE_UNAVAILABLE", "Admin service temporarily unavailable.");
  else safe = new AdminError("INTERNAL_ERROR", "An unexpected error occurred. Please try again.");
  const body: AdminErrorResponse = { error: { code: safe.code, message: safe.message, ...(safe.fieldErrors ? { fieldErrors: safe.fieldErrors } : {}) } };
  return Response.json(body, { status: safe.status, headers: { "Cache-Control": "private, no-store", ...(safe.retryAfter ? { "Retry-After": String(safe.retryAfter) } : {}) } });
}

export async function adminEndpoint(work: () => Promise<Response>): Promise<Response> {
  try { return await work(); } catch (error) { return adminErrorResponse(error); }
}
