import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE_NAME, ADMIN_DEFAULT_PAGE_SIZE, type AdminOrderFilters as FilterValues } from "@/contracts/admin";
import { getAdminIdentity } from "@/lib/server/admin/auth";
import { listAdminOrders, parseAdminOrderFilters } from "@/lib/server/admin/orders";
import { AdminError } from "@/lib/server/admin/errors";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminOrderFilters } from "@/components/admin/order-filters";
import { CompletionBadge } from "@/components/admin/status-badge";
import { adminDateTime } from "@/components/admin/format";
import { money } from "@/components/format";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const admin = await getAdminIdentity(rawToken);
  if (!admin) redirect("/admin");

  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(raw)) {
    if (Array.isArray(value)) value.forEach((part) => params.append(name, part));
    else if (value !== undefined) params.set(name, value);
  }

  let filters: FilterValues;
  try {
    filters = parseAdminOrderFilters(params);
  } catch (error) {
    if (!(error instanceof AdminError) || error.code !== "VALIDATION_ERROR") throw error;
    return (
      <AdminShell admin={admin}>
        <h1 className="display-font mb-8 text-4xl sm:text-5xl">Orders</h1>
        <div className="notice notice-error mb-6" role="alert"><p className="font-medium">Please adjust the order filters.</p><p className="mt-2">{error.message}</p>{error.fieldErrors && <ul className="mt-2 list-inside list-disc text-xs">{Object.entries(error.fieldErrors).flatMap(([field, messages]) => messages.map((message, index) => <li key={`${field}-${index}`}>{field}: {message}</li>))}</ul>}</div>
        <AdminOrderFilters key={params.toString()} from={params.get("from") ?? undefined} to={params.get("to") ?? undefined} pageSize={ADMIN_DEFAULT_PAGE_SIZE} errors={error.fieldErrors} />
      </AdminShell>
    );
  }

  let result;
  try {
    result = await listAdminOrders(rawToken, filters);
  } catch (error) {
    if (error instanceof AdminError && error.code === "ADMIN_UNAUTHORIZED") redirect("/admin");
    throw error;
  }

  function pageLink(page: number) {
    const next = new URLSearchParams();
    if (filters.from) next.set("from", filters.from);
    if (filters.to) next.set("to", filters.to);
    next.set("page", String(page));
    next.set("pageSize", String(filters.pageSize));
    return `/admin/orders?${next.toString()}`;
  }

  return (
    <AdminShell admin={admin}>
      <div className="mb-8 flex flex-wrap items-end justify-between gap-5">
        <div><p className="eyebrow mb-4 text-clay">A clear view of every order</p><h1 className="display-font text-4xl sm:text-5xl">Orders</h1></div>
        <p className="text-xs leading-6 muted">Newest first · All times UTC<br />Select an order reference to view its details.</p>
      </div>
      <AdminOrderFilters key={params.toString()} from={filters.from} to={filters.to} pageSize={filters.pageSize} />
      <p className="mb-5 text-sm muted">{result.pagination.totalItems} {result.pagination.totalItems === 1 ? "order" : "orders"}{filters.from || filters.to ? " in this date range" : " total"}</p>
      {result.items.length ? (
        <div className="overflow-x-auto border border-ink/15 bg-white/40" role="region" aria-label="Order list" tabIndex={0}>
          <table className="w-full min-w-200 text-left text-sm">
            <caption className="sr-only">Orders sorted newest first, with order placement times in UTC.</caption>
            <thead className="border-b border-ink/15 bg-mist text-[10px] uppercase tracking-wider"><tr><th scope="col" className="p-4">Order reference</th><th scope="col" className="p-4">Placed (UTC)</th><th scope="col" className="p-4">Customer</th><th scope="col" className="p-4">Items</th><th scope="col" className="p-4">Total</th><th scope="col" className="p-4">Completion</th></tr></thead>
            <tbody>{result.items.map((order) => (
              <tr key={order.id} className="border-b border-ink/10 last:border-b-0 hover:bg-mist/40">
                <td className="p-4"><Link href={`/admin/orders/${order.id}`} className="font-mono text-xs font-medium underline underline-offset-4" aria-label={`View order ${order.id}`}>{order.id.slice(0, 8)}…</Link></td>
                <td className="whitespace-nowrap p-4 text-xs"><time dateTime={order.createdAt}>{adminDateTime(order.createdAt)}</time></td>
                <td className="max-w-64 p-4"><p className="break-words font-medium">{order.customer.name}</p><p className="mt-1 break-all text-xs muted">{order.customer.email}</p></td>
                <td className="p-4 text-xs"><p>{order.quantity} {order.quantity === 1 ? "item" : "items"}</p><p className="mt-1 muted">{order.itemCount} {order.itemCount === 1 ? "product" : "products"}</p></td>
                <td className="whitespace-nowrap p-4">{money(order.totalMinor)} <span className="text-[10px] muted">USD</span></td>
                <td className="p-4"><CompletionBadge status={order.completionStatus} /></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : (
        <section className="border border-ink/15 bg-white/40 px-6 py-16 text-center"><h2 className="display-font text-3xl">No orders here yet.</h2><p className="mt-4 text-sm leading-7 muted">{result.pagination.totalItems ? "This page is beyond the available orders." : filters.from || filters.to ? "No orders were placed in this UTC date range. Try adjusting the dates." : "Completed simulated checkouts will appear here, starting as Pending."}</p>{filters.page > 1 && <Link href={pageLink(1)} className="button-secondary mt-6">Return to the first page</Link>}</section>
      )}
      {(result.pagination.totalPages > 1 || filters.page > 1) && (
        <nav className="mt-8 flex flex-wrap items-center justify-between gap-5 text-xs" aria-label="Order list pagination">
          <p className="muted">Page {filters.page} · {result.pagination.totalPages} {result.pagination.totalPages === 1 ? "available page" : "available pages"}</p>
          <div className="flex gap-3">{filters.page > 1 ? <Link href={pageLink(filters.page - 1)} className="button-secondary">Previous</Link> : <span className="button-secondary opacity-40" aria-disabled="true">Previous</span>}{filters.page < result.pagination.totalPages ? <Link href={pageLink(filters.page + 1)} className="button-secondary">Next</Link> : <span className="button-secondary opacity-40" aria-disabled="true">Next</span>}</div>
        </nav>
      )}
    </AdminShell>
  );
}
