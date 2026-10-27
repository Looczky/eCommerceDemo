"use client";

import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { AdminLoginRequest, AdminSessionResponse } from "@/contracts/admin";
import type { FieldErrors } from "@/contracts/errors";
import { adminRequest, AdminRequestError } from "./api-client";

export function AdminLoginForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const inFlight = useRef(false);
  const feedback = useRef<HTMLDivElement>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const request: AdminLoginRequest = {
      username: String(data.get("username") ?? "").trim(),
      password: String(data.get("password") ?? ""),
    };
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    setErrors({});
    try {
      await adminRequest<AdminSessionResponse>("/api/admin/login", "POST", request);
      router.replace("/admin/orders");
      router.refresh();
    } catch (error) {
      if (error instanceof AdminRequestError) {
        setErrors(error.response?.error.fieldErrors ?? {});
        setMessage(error.status === 429
          ? `Too many sign-in attempts. ${error.retryAfter ? `Try again in ${Math.max(1, Math.ceil(error.retryAfter / 60))} minutes.` : "Please wait before trying again."}`
          : error.status === 401 ? "The username or password was not accepted." : error.message);
      } else {
        setMessage("We couldn't reach the sign-in service. Please try again.");
      }
      const password = form.elements.namedItem("password");
      if (password instanceof HTMLInputElement) password.value = "";
      window.requestAnimationFrame(() => feedback.current?.focus());
      setBusy(false);
    } finally {
      inFlight.current = false;
    }
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-5">
      {message && <div className="notice notice-error" tabIndex={-1} ref={feedback} role="alert">{message}</div>}
      <fieldset disabled={busy} className="space-y-5">
        <legend className="sr-only">Administrator credentials</legend>
        <div>
          <label htmlFor="admin-username" className="field-label">Username</label>
          <input id="admin-username" name="username" className="field" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={64} aria-invalid={!!errors.username} aria-describedby={errors.username ? "admin-username-error" : undefined} />
          {errors.username && <p id="admin-username-error" className="mt-2 text-xs text-clay">{errors.username.join(" ")}</p>}
        </div>
        <div>
          <label htmlFor="admin-password" className="field-label">Password</label>
          <input id="admin-password" name="password" type="password" className="field" autoComplete="current-password" required maxLength={256} aria-invalid={!!errors.password} aria-describedby={errors.password ? "admin-password-error" : undefined} />
          {errors.password && <p id="admin-password-error" className="mt-2 text-xs text-clay">{errors.password.join(" ")}</p>}
        </div>
        <button className="button-primary w-full" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      </fieldset>
      <p className="text-xs leading-6 muted">Access is restricted to the configured administrator. Public account registration is unavailable.</p>
    </form>
  );
}
