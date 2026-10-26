import type { ApiErrorResponse } from "@/contracts/errors";

export class ClientApiError extends Error {
  constructor(public status: number, public response: ApiErrorResponse | null) {
    super(response?.error.message ?? "We couldn't connect. Please try again.");
  }
}

export async function postJson<T>(path: string, body: unknown, options: { signal?: AbortSignal; idempotencyKey?: string; sessionMarker?: string; onResponse?: (response: Response) => void } = {}): Promise<T> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json", ...(options.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : {}), ...(options.sessionMarker ? { "Checkout-Session": options.sessionMarker } : {}) },
    body: JSON.stringify(body),
    signal: options.signal,
  });
  if (!response.ok) {
    let error: ApiErrorResponse | null = null;
    try {
      const value = await response.json();
      if (value?.error && typeof value.error.code === "string" && typeof value.error.message === "string") error = value;
    } catch { /* An unavailable service may return a non-JSON response. */ }
    throw new ClientApiError(response.status, error);
  }
  options.onResponse?.(response);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
