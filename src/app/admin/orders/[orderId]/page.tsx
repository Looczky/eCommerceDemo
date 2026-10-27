import Link from "next/link";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ADMIN_COOKIE_NAME } from "@/contracts/admin";
import { getAdminIdentity } from "@/lib/server/admin/auth";
import { getAdminOrder } from "@/lib/server/admin/orders";
import { AdminError } from "@/lib/server/admin/errors";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminCompletionControl } from "@/components/admin/completion-control";
import { adminDateTime } from "@/components/admin/format";
import { money } from "@/components/format";

export const dynamic = "force-dynamic";

export default async function AdminOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  const admin = await getAdminIdentity(rawToken);
  if (!admin) redirect("/admin");

  const { orderId } = await params;
  let order;
  try {
    order = await getAdminOrder(rawToken, orderId);
  } catch (error) {
    if (error instanceof AdminError && error.code === "ADMIN_UNAUTHORIZED") redirect("/admin");
    throw error;
  }
  if (!order) notFound();

  return (
    <AdminShell admin={admin}>
      <Link href="/admin/orders" className="text-xs underline underline-offset-4">← All orders</Link>
      <div className="mb-9 mt-7"><p className="eyebrow text-clay">Order details</p><h1 className="display-font mt-4 text-4xl">Order <span className="break-all">{order.id.slice(0, 8)}</span></h1><p className="mt-4 break-all font-mono text-xs muted">{order.id}</p><p className="mt-3 text-xs muted">Placed <time dateTime={order.createdAt}>{adminDateTime(order.createdAt)}</time></p></div>
      <div className="grid gap-8 lg:grid-cols-[1fr_330px]">
        <div className="space-y-8">
          <section className="border border-ink/15 bg-white/40 p-5 sm:p-7" aria-labelledby="admin-purchased-items">
            <h2 id="admin-purchased-items" className="display-font mb-5 text-2xl">Purchased items</h2>
            <p className="mb-5 text-xs leading-6 muted">Names, SKUs, quantities and prices reflect the original purchase.</p>
            <ul>{order.items.map((item) => <li key={item.productId} className="flex flex-wrap justify-between gap-4 border-t border-ink/10 py-5 text-sm"><div><h3 className="font-medium">{item.productName}</h3><p className="mt-2 text-xs muted">SKU {item.sku}</p><p className="mt-2 text-xs muted">{item.quantity} × {money(item.unitPriceMinor)}</p></div><p className="whitespace-nowrap">{money(item.lineTotalMinor)}</p></li>)}</ul>
            <dl className="ml-auto mt-4 max-w-sm space-y-3 border-t border-ink/15 pt-5 text-sm"><div className="flex justify-between"><dt className="muted">Subtotal</dt><dd>{money(order.subtotalMinor)}</dd></div><div className="flex justify-between"><dt className="muted">Demo shipping</dt><dd>{money(order.shippingMinor)}</dd></div><div className="flex justify-between"><dt className="muted">Demo tax</dt><dd>{money(order.taxMinor)}</dd></div><div className="flex justify-between border-t border-ink/15 pt-4 text-lg"><dt>Total <span className="text-xs muted">USD</span></dt><dd>{money(order.totalMinor)}</dd></div></dl>
          </section>
          <div className="grid gap-6 sm:grid-cols-2">
            <section className="border border-ink/15 bg-white/40 p-6" aria-labelledby="admin-customer"><h2 id="admin-customer" className="eyebrow mb-5">Customer</h2><p className="break-words text-sm font-medium">{order.customer.name}</p><p className="mt-3 break-all text-sm muted">{order.customer.email}</p></section>
            <section className="border border-ink/15 bg-white/40 p-6" aria-labelledby="admin-shipping"><h2 id="admin-shipping" className="eyebrow mb-5">Shipping address</h2><address className="text-sm not-italic leading-7 muted"><p className="break-words">{order.shippingAddress.line1}</p>{order.shippingAddress.line2 && <p className="break-words">{order.shippingAddress.line2}</p>}<p className="break-words">{order.shippingAddress.city}, {order.shippingAddress.postalCode}</p><p>United States</p></address></section>
          </div>
        </div>
        <aside className="space-y-6 self-start">
          <AdminCompletionControl key={`${order.id}:${order.completionStatus}:${order.completedAt ?? ""}`} initialOrder={order} />
          <section className="border border-ink/15 bg-white/40 p-6"><p className="eyebrow mb-4">Checkout confirmation</p><p className="text-sm font-medium">Simulated · Confirmed</p><p className="mt-3 text-xs leading-6 muted">This purchase was confirmed by the demo checkout. No payment was taken and no shipment is sent. Completion is tracked separately above.</p></section>
        </aside>
      </div>
    </AdminShell>
  );
}
