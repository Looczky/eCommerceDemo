"use client";

import type { AdminErrorResponse } from "@/contracts/admin";

export class AdminRequestError extends Error {
  constructor(
    public readonly status: number,
    public readonly response: AdminErrorResponse | null,
    public readonly retryAfter: number | null,
  ) {
    super(response?.error.message ?? "The request could not be completed. Please try again.");
  }
}

export async function adminRequest<T>(path: string, method: "POST" | "PATCH", body: unknown): Promise<T> {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    cache: "no-store",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    let error: AdminErrorResponse | null = null;
    try {
      const value = await response.json();
      if (typeof value?.error?.code === "string" && typeof value.error.message === "string") error = value;
    } catch { /* Infrastructure errors may not contain JSON. */ }
    const rawRetry = response.headers.get("Retry-After");
    const retryAfter = rawRetry && /^\d+$/.test(rawRetry) ? Number(rawRetry) : null;
    throw new AdminRequestError(response.status, error, retryAfter);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}
