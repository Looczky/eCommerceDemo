"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ORDER_COMPLETION_STATUSES, type AdminOrderDetailDto, type AdminOrderResponse, type OrderCompletionStatus } from "@/contracts/admin";
import { adminRequest, AdminRequestError } from "./api-client";
import { adminDateTime } from "./format";
import { CompletionBadge } from "./status-badge";

export function AdminCompletionControl({ initialOrder }: { initialOrder: AdminOrderDetailDto }) {
  const router = useRouter();
  const [order, setOrder] = useState(initialOrder);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const feedback = useRef<HTMLParagraphElement>(null);

  async function update(completionStatus: OrderCompletionStatus) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    setFailed(false);
    try {
      const response = await adminRequest<AdminOrderResponse>(`/api/admin/orders/${order.id}/completion`, "PATCH", { completionStatus });
      if (!response?.order || response.order.id !== order.id || !ORDER_COMPLETION_STATUSES.includes(response.order.completionStatus)) {
        throw new Error("The update response was incomplete.");
      }
      setOrder(response.order);
      setMessage(`Order marked ${response.order.completionStatus === "COMPLETED" ? "Completed" : "Pending"}.`);
      router.refresh();
    } catch (error) {
      if (error instanceof AdminRequestError && error.status === 401) {
        router.replace("/admin");
        router.refresh();
      } else {
        setFailed(true);
        setMessage(error instanceof AdminRequestError && error.response
          ? error.message
          : "The update could not be confirmed. The displayed status is unchanged. Refresh or retry the same desired status.");
        window.requestAnimationFrame(() => feedback.current?.focus());
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  const desired: OrderCompletionStatus = order.completionStatus === "COMPLETED" ? "PENDING" : "COMPLETED";
  return (
    <section className="border border-ink/15 bg-mist p-6 sm:p-7" aria-labelledby="admin-completion-title">
      <p className="eyebrow mb-5" id="admin-completion-title">Order completion</p>
      <CompletionBadge status={order.completionStatus} />
      <p className="mt-4 text-xs leading-6 muted">{order.completedAt ? `Marked completed ${adminDateTime(order.completedAt)}.` : "Awaiting an administrator’s completion mark."}</p>
      <button type="button" className="button-primary mt-6 w-full" disabled={busy} onClick={() => void update(desired)}>{busy ? "Saving status…" : desired === "COMPLETED" ? "Mark completed" : "Mark pending"}</button>
      {message && <p className={`mt-4 text-xs leading-6 ${failed ? "text-clay" : "text-ink"}`} ref={feedback} tabIndex={-1} role={failed ? "alert" : "status"}>{message}</p>}
      <p className="mt-5 border-t border-ink/15 pt-4 text-xs leading-6 muted">This administrative mark does not change checkout confirmation, payment, inventory, or purchased totals.</p>
    </section>
  );
}
