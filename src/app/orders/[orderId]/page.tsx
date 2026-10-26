import Link from "next/link";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getOrderForGuest } from "@/lib/server/orders";
import { GUEST_COOKIE_NAME } from "@/contracts/limits";
import { money } from "@/components/format";
import { ArrowIcon, CheckIcon } from "@/components/icons";

export const dynamic = "force-dynamic";
export const metadata = { title: "Order confirmation", robots: { index: false, follow: false } };

export default async function OrderConfirmationPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const cookieStore = await cookies();
  const order = await getOrderForGuest(orderId, cookieStore.get(GUEST_COOKIE_NAME)?.value);
  if (!order) notFound();
  return <main id="main" className="container-shell max-w-4xl py-14 sm:py-20">
    <div className="mb-12 text-center"><div className="mx-auto mb-7 flex h-16 w-16 items-center justify-center rounded-full border border-ink/20 bg-mist"><CheckIcon className="h-8 w-8" /></div><p className="eyebrow text-clay">A little something to look forward to</p><h1 className="display-font mt-4 text-4xl tracking-[-.03em] sm:text-5xl">Good things, confirmed.</h1><p className="mx-auto mt-5 max-w-lg text-sm leading-7 muted">Your simulated order has been saved. Thank you for trying Form & Field. No payment was taken, and no shipment or email will be sent.</p></div>
    <div className="mb-7 grid gap-5 border-y border-ink/15 py-6 text-xs sm:grid-cols-[1.5fr_1fr_1fr]"><div><p className="eyebrow mb-2 text-[9px] muted">Order reference</p><p className="break-all font-mono">{order.id}</p></div><div><p className="eyebrow mb-2 text-[9px] muted">Placed</p><p>{new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeZone: "UTC" }).format(new Date(order.createdAt))} · UTC</p></div><div><p className="eyebrow mb-2 text-[9px] muted">Status</p><p>Simulated · Confirmed</p></div></div>
    <section aria-labelledby="order-items"><h2 id="order-items" className="display-font mb-5 text-2xl">Your considered collection</h2><ul>{order.items.map((item) => <li key={item.productId} className="flex flex-wrap items-center justify-between gap-4 border-b border-ink/10 py-5 text-sm"><div><p className="font-medium">{item.productName}</p><p className="mt-2 text-xs muted">{item.quantity} × {money(item.unitPriceMinor)} · {item.sku}</p></div><p>{money(item.lineTotalMinor)}</p></li>)}</ul></section>
    <dl className="ml-auto mt-7 max-w-sm space-y-3 text-sm"><div className="flex justify-between"><dt className="muted">Subtotal</dt><dd>{money(order.subtotalMinor)}</dd></div><div className="flex justify-between"><dt className="muted">Demo shipping</dt><dd>{money(order.shippingMinor)}</dd></div><div className="flex justify-between"><dt className="muted">Demo tax</dt><dd>{money(order.taxMinor)}</dd></div><div className="flex justify-between border-t border-ink/20 pt-4 text-xl"><dt>Total <span className="text-xs muted">USD</span></dt><dd>{money(order.totalMinor)}</dd></div></dl>
    <div className="mt-10 border border-ink/15 bg-mist px-6 py-5 text-xs leading-6 muted">Save this page in the same browser to revisit it. Confirmation access requires your checkout cookie; clearing cookies will remove access. No personal contact details are displayed here.</div>
    <div className="mt-9 text-center"><Link href="/#catalog" className="button-primary">Back to the good things <ArrowIcon /></Link></div>
  </main>;
}
