import type { OrderCompletionStatus } from "@/contracts/admin";

export function CompletionBadge({ status }: { status: OrderCompletionStatus }) {
  const completed = status === "COMPLETED";
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium ${completed ? "border-emerald-800/20 bg-emerald-50 text-emerald-900" : "border-amber-800/20 bg-amber-50 text-amber-900"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${completed ? "bg-emerald-700" : "bg-amber-700"}`} aria-hidden="true" />
      {completed ? "Completed" : "Pending"}
    </span>
  );
}
