import type { ReactNode } from "react";
import type { CartQuoteDto } from "@/contracts/cart";
import { money } from "./format";

export function OrderSummary({ quote, loading = false, children }: { quote: CartQuoteDto | null; loading?: boolean; children?: ReactNode }) {
  return <aside className="self-start border border-ink/15 bg-[#eeeee6] p-6 lg:sticky lg:top-6 lg:p-8" aria-label="Order summary">
    <p className="eyebrow mb-7">The considered total</p>
    <dl className="space-y-4 text-sm"><div className="flex justify-between gap-4"><dt className="muted">Subtotal</dt><dd>{quote?.subtotalMinor == null ? "—" : money(quote.subtotalMinor)}</dd></div><div className="flex justify-between gap-4"><dt className="muted">Shipping <span className="text-[10px]">(demo)</span></dt><dd>{money(0)}</dd></div><div className="flex justify-between gap-4"><dt className="muted">Tax <span className="text-[10px]">(demo)</span></dt><dd>{money(0)}</dd></div><div className="flex justify-between gap-4 border-t border-ink/20 pt-5 text-lg"><dt>Total <span className="text-[10px] muted">USD</span></dt><dd>{quote?.totalMinor == null ? "—" : money(quote.totalMinor)}</dd></div></dl>
    {loading && <p className="mt-4 text-xs muted" role="status">Checking current prices and availability…</p>}
    {!!quote && !quote.canCheckout && quote.items.length > 0 && <p className="mt-4 text-xs leading-6 text-clay">Please resolve the unavailable items before checking out.</p>}
    <div className="mt-7">{children}</div>
    <p className="mt-5 text-[11px] leading-6 muted">This is a simulated purchase. No payment is collected. Shipping and tax are $0 for demo purposes.</p>
  </aside>;
}
