"use client";

import Link from "next/link";
import Image from "next/image";
import { useCart } from "@/hooks/use-cart";
import { useCartQuote } from "@/hooks/use-cart-quote";
import { MAX_QUANTITY } from "@/contracts/limits";
import { OrderSummary } from "./order-summary";
import { money } from "./format";
import { ArrowIcon, BagIcon } from "./icons";

export function CartView() {
  const cart = useCart();
  const { quote, loading, error, refresh } = useCartQuote(cart.items, cart.hydrated);
  if (!cart.hydrated) return <p role="status" className="py-12 text-sm muted">Restoring your cart…</p>;
  if (!cart.items.length && !cart.attempt) return <div className="border-y border-ink/15 py-20 text-center"><BagIcon className="mx-auto mb-6 h-10 w-10" /><h2 className="display-font text-3xl">A little room for something good.</h2><p className="mt-4 text-sm muted">Your cart is empty. Let’s find your next everyday essential.</p>{cart.notice && <p className="mt-4 text-xs muted">{cart.notice}</p>}<Link href="/#catalog" className="button-primary mt-8">Explore the collection <ArrowIcon /></Link></div>;
  return <>
    {cart.notice && <p className="notice mb-6" role="status">{cart.notice}</p>}
    {cart.locked && <p className="notice mb-6">Your saved checkout is waiting to be resolved. Cart changes are paused in this tab. <Link href="/checkout" className="font-medium underline underline-offset-4">Return to checkout</Link>.</p>}
    {error && <div className="notice notice-error mb-6" role="alert">{error}<button onClick={refresh} className="ml-3 underline underline-offset-4">Check again</button></div>}
    <div className="grid gap-10 lg:grid-cols-[1fr_360px] lg:gap-14">
      <div>
        <div className="mb-2 hidden border-b border-ink/15 pb-4 text-[10px] uppercase tracking-wider muted sm:grid sm:grid-cols-[1fr_100px_100px]"><span>Good things in your cart</span><span>Quantity</span><span className="text-right">Total</span></div>
        {loading && <p className="py-10 text-sm muted" role="status">Checking your {cart.items.length} cart {cart.items.length === 1 ? "item" : "items"}…</p>}
        {quote?.items.map((line) => <article key={line.productId} className="grid grid-cols-[80px_1fr] gap-4 border-b border-ink/15 py-6 sm:grid-cols-[100px_1fr_100px_100px] sm:items-center sm:gap-5">
          <div className="relative aspect-square bg-mist">{line.product ? <Image src={line.product.imageUrl} alt={line.product.imageAlt} fill sizes="100px" className="object-cover" /> : <div className="flex h-full items-center justify-center text-xs muted">Unavailable</div>}</div>
          <div><h2 className="text-sm font-medium">{line.product ? <Link href={`/products/${line.product.slug}`}>{line.product.name}</Link> : "Product no longer available"}</h2>{line.product && <p className="mt-2 text-xs muted">{money(line.product.unitPriceMinor)} each</p>}{line.issue && <p className="mt-2 text-xs leading-5 text-clay">{line.issue === "INSUFFICIENT_STOCK" ? `Only ${line.product?.stockQuantity ?? 0} available. Reduce your quantity.` : "Please remove this product to continue."}</p>}<button className="mt-3 text-[11px] underline underline-offset-4 disabled:opacity-40" type="button" disabled={cart.locked} onClick={() => cart.removeItem(line.productId)}>Remove</button></div>
          <div className="col-start-2 sm:col-start-auto"><label className="sr-only" htmlFor={`qty-${line.productId}`}>Quantity for {line.product?.name ?? "unavailable product"}</label><input id={`qty-${line.productId}`} className="field w-20" type="number" min={1} max={MAX_QUANTITY} value={line.quantity} disabled={cart.locked || !line.product} onChange={(event) => cart.setQuantity(line.productId, Number(event.target.value))} /></div>
          <p className="col-start-2 text-sm sm:col-start-auto sm:text-right">{line.lineTotalMinor === null ? "—" : money(line.lineTotalMinor)}</p>
        </article>)}
        {!quote && error && <div className="space-y-4 border-b border-ink/15 py-5">{cart.items.map((item, index) => <div className="flex items-center justify-between text-sm" key={item.productId}><span>Saved item {index + 1} · Quantity {item.quantity}</span><button className="underline disabled:opacity-40" disabled={cart.locked} onClick={() => cart.removeItem(item.productId)}>Remove item</button></div>)}</div>}
        <Link href="/#catalog" className="mt-7 inline-block text-xs underline underline-offset-4">← Continue exploring</Link>
      </div>
      <OrderSummary quote={quote} loading={loading}>{quote?.canCheckout && !cart.locked ? <Link href="/checkout" className="button-primary w-full">Continue to checkout <ArrowIcon /></Link> : <button disabled className="button-primary w-full">Continue to checkout <ArrowIcon /></button>}</OrderSummary>
    </div>
  </>;
}
