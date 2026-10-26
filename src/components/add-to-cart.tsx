"use client";

import { useState } from "react";
import Link from "next/link";
import type { ProductSummaryDto } from "@/contracts/catalog";
import { MAX_QUANTITY } from "@/contracts/limits";
import { useCart } from "@/hooks/use-cart";
import { useCartQuote } from "@/hooks/use-cart-quote";
import { BagIcon } from "./icons";

export function AddToCart({ product }: { product: ProductSummaryDto }) {
  const cart = useCart();
  const { quote, error: quoteError } = useCartQuote(cart.items, cart.hydrated);
  const [quantity, setQuantity] = useState(1);
  const [message, setMessage] = useState("");
  const existing = cart.items.find((item) => item.productId === product.id)?.quantity ?? 0;
  const max = Math.max(0, Math.min(MAX_QUANTITY, product.stockQuantity) - existing);
  function add() {
    const error = cart.addItem(product.id, quantity);
    setMessage(error ?? `${quantity} ${quantity === 1 ? "item" : "items"} added to your cart.`);
  }
  return <div className="space-y-4">
    <div className="flex gap-3"><label className="sr-only" htmlFor="product-quantity">Quantity</label><input id="product-quantity" type="number" min={1} max={Math.max(1, max)} value={quantity} onChange={(event) => { const value = Number(event.target.value); if (Number.isInteger(value) && value >= 1) setQuantity(Math.min(value, Math.max(1, max))); }} className="field w-22" disabled={!product.inStock || cart.locked || !cart.hydrated || max === 0} /><button type="button" className="button-primary flex-1" disabled={!product.inStock || !cart.hydrated || cart.locked || max === 0 || quantity > max} onClick={add}><BagIcon />{!product.inStock ? "Currently sold out" : max === 0 ? "Maximum in your cart" : "Add to cart"}</button></div>
    <p className="min-h-5 text-sm" role="status" aria-live="polite">{message && <>{message} <Link href="/cart" className="ml-2 underline underline-offset-4">View cart</Link></>}</p>
    {cart.locked && <p className="notice">A checkout is waiting to be resolved. <Link href="/checkout" className="underline">Return to checkout</Link> before changing your cart.</p>}
    {quote?.items.some((item) => item.issue) && <p className="text-xs leading-6 text-clay">Some items in your cart need attention. <Link href="/cart" className="underline">Review current availability</Link> before checkout.</p>}
    {quoteError && <p className="text-xs leading-6 muted">Your cart is saved, but availability could not be checked. Review it in your cart before checkout.</p>}
    {cart.notice && <p className="text-xs muted">{cart.notice}</p>}
  </div>;
}
