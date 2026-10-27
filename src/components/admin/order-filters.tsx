"use client";

import Link from "next/link";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import type { FieldErrors } from "@/contracts/errors";

export function AdminOrderFilters({ from, to, pageSize, errors = {} }: { from?: string; to?: string; pageSize: number; errors?: FieldErrors }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState("");
  const feedback = useRef<HTMLParagraphElement>(null);
  const dateValue = (value: string | undefined) => value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : "";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const lower = String(data.get("from") ?? "");
    const upper = String(data.get("to") ?? "");
    if (lower && upper && lower > upper) {
      setMessage("The start date must be on or before the end date.");
      window.requestAnimationFrame(() => feedback.current?.focus());
      return;
    }
    setMessage("");
    const params = new URLSearchParams();
    if (lower) params.set("from", lower);
    if (upper) params.set("to", upper);
    params.set("pageSize", String(pageSize));
    startTransition(() => router.push(`/admin/orders?${params.toString()}`));
  }

  return (
    <form onSubmit={submit} className="mb-8 border border-ink/15 bg-white/40 p-5 sm:p-6" aria-label="Filter orders by placement date">
      <div className="grid items-end gap-5 sm:grid-cols-[1fr_1fr_auto]">
        <div><label htmlFor="admin-from" className="field-label">From date (00:00 UTC, inclusive)</label><input className="field" id="admin-from" type="date" name="from" min="0001-01-01" max="9998-12-31" defaultValue={dateValue(from)} aria-invalid={!!errors.from} aria-describedby={errors.from ? "admin-from-error" : "admin-date-help"} />{errors.from && <p className="mt-2 text-xs text-clay" id="admin-from-error">{errors.from.join(" ")}</p>}</div>
        <div><label htmlFor="admin-to" className="field-label">To date (entire UTC day, inclusive)</label><input className="field" id="admin-to" type="date" name="to" min="0001-01-01" max="9998-12-31" defaultValue={dateValue(to)} aria-invalid={!!errors.to} aria-describedby={errors.to ? "admin-to-error" : "admin-date-help"} />{errors.to && <p className="mt-2 text-xs text-clay" id="admin-to-error">{errors.to.join(" ")}</p>}</div>
        <button type="submit" className="button-primary" disabled={pending}>{pending ? "Applying…" : "Apply dates"}</button>
      </div>
      <div className="mt-4 flex flex-wrap justify-between gap-3 text-xs"><p id="admin-date-help" className="muted">Dates filter when an order was placed. All dates and times use UTC.</p><Link href="/admin/orders" className="underline underline-offset-4">Clear filters</Link></div>
      {message && <p className="notice notice-error mt-4" ref={feedback} tabIndex={-1} role="alert">{message}</p>}
    </form>
  );
}
