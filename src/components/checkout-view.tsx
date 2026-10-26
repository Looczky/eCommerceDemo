"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent, type InputHTMLAttributes } from "react";
import type { CheckoutRequest, OrderResponse, PendingCheckoutAttempt } from "@/contracts/checkout";
import type { FieldErrors } from "@/contracts/errors";
import { MAX_ADDRESS_LINE_LENGTH, MAX_CITY_LENGTH, MAX_CUSTOMER_NAME_LENGTH, MAX_EMAIL_LENGTH } from "@/contracts/limits";
import { useCart } from "@/hooks/use-cart";
import { useCartQuote } from "@/hooks/use-cart-quote";
import { ClientApiError, postJson } from "./api-client";
import { OrderSummary } from "./order-summary";
import { money } from "./format";
import { ArrowIcon } from "./icons";

function FormField({ label, name, errors, ...props }: { label: string; name: string; errors: FieldErrors } & InputHTMLAttributes<HTMLInputElement>) {
  const id = name.replaceAll(".", "-");
  const messages = errors[name];
  return <div><label className="field-label" htmlFor={id}>{label}</label><input className="field" id={id} name={name} aria-invalid={!!messages} aria-describedby={messages ? `${id}-error` : undefined} {...props} />{messages && <p className="mt-2 text-xs text-clay" id={`${id}-error`}>{messages.join(" ")}</p>}</div>;
}

export function CheckoutView() {
  const cart = useCart();
  const { hydrated, attempt, setBusy, saveAttempt, clearAttempt, completePurchase, isCurrentAttempt } = cart;
  const { quote, error: quoteError, loading, refresh } = useCartQuote(cart.items, hydrated && !attempt);
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formValues, setFormValues] = useState<CheckoutRequest | null>(null);
  const [sessionLost, setSessionLost] = useState(false);
  const inFlight = useRef(false);
  const autoStarted = useRef(false);
  const errorRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const sendAttempt = useCallback(async (saved: PendingCheckoutAttempt) => {
    if (inFlight.current) return;
    if (!saved.sessionMarker || !/^[0-9a-f]{64}$/.test(saved.sessionMarker)) {
      setSessionLost(true);
      setMessage("This older saved checkout cannot verify its original browser identity. It remains locked; check for a prior confirmation before explicitly abandoning it.");
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setSessionLost(false);
    setMessage("Confirming your simulated order…");
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 20_000);
    try {
      const response = await postJson<OrderResponse>("/api/orders", saved.body, { idempotencyKey: saved.key, sessionMarker: saved.sessionMarker, signal: controller.signal });
      if (!response?.order || typeof response.order.id !== "string") throw new Error("An incomplete confirmation was received.");
      const completion = await completePurchase(saved, response.order.id);
      if (completion === "stale") return;
      if (completion === "blocked") {
        setMessage("Your order is confirmed, but browser storage could not safely finish cart recovery. Restore storage access and retry the saved checkout; it will reuse the same order.");
        return;
      }
      router.push(`/orders/${response.order.id}`);
      router.refresh();
    } catch (error) {
      if (!isCurrentAttempt(saved.key)) return;
      if (error instanceof ClientApiError && error.response?.error.code === "SESSION_REQUIRED") {
        setSessionLost(true);
        setMessage("The browser identity for this checkout is missing or changed. We cannot safely recover its order. We have not created a new session or resubmitted it as a new purchase.");
      } else if (error instanceof ClientApiError && [400, 403, 409, 413, 415].includes(error.status) && error.response) {
        setFormValues(saved.body);
        clearAttempt();
        refresh();
        setFieldErrors(error.response.error.fieldErrors ?? {});
        const code = error.response.error.code;
        setMessage(code === "PRICE_CHANGED" ? "A price changed while you were checking out. Review the updated total before trying again." : code === "INSUFFICIENT_STOCK" || code === "PRODUCT_UNAVAILABLE" ? "Some items are no longer available in the requested quantity. Update your cart before continuing." : error.message);
      } else {
        setMessage("We couldn't confirm whether your order completed. Your exact checkout has been saved. Retry below with the same request to avoid placing a duplicate order.");
      }
      window.requestAnimationFrame(() => {
        const fields = error instanceof ClientApiError ? error.response?.error.fieldErrors : undefined;
        const first = fields ? Object.keys(fields).find((name) => name.startsWith("customer.") || name.startsWith("shippingAddress.")) : undefined;
        const field = first ? formRef.current?.elements.namedItem(first) : null;
        if (field instanceof HTMLElement) field.focus();
        else errorRef.current?.focus();
      });
    } finally {
      window.clearTimeout(timeout);
      inFlight.current = false;
      if (isCurrentAttempt(saved.key)) setBusy(false);
    }
  }, [clearAttempt, completePurchase, isCurrentAttempt, refresh, router, setBusy]);

  useEffect(() => {
    if (hydrated && attempt && !autoStarted.current) {
      autoStarted.current = true;
      void sendAttempt(attempt);
    }
  }, [hydrated, attempt, sendAttempt]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (cart.locked || !quote?.canCheckout || inFlight.current) return;
    if (!navigator.locks) {
      setMessage("This browser cannot safely coordinate checkout recovery. Use a browser with Web Locks support. No order was submitted.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? "").trim();
    const body: CheckoutRequest = {
      items: quote.items.map((item) => ({ productId: item.productId, quantity: item.quantity, expectedUnitPriceMinor: item.product!.unitPriceMinor })),
      customer: { name: text("customer.name"), email: text("customer.email").toLowerCase() },
      shippingAddress: { line1: text("shippingAddress.line1"), line2: text("shippingAddress.line2"), city: text("shippingAddress.city"), postalCode: text("shippingAddress.postalCode"), countryCode: "US" },
    };
    setFormValues(body);
    setFieldErrors({});
    setMessage("");
    setBusy(true);
    try {
      // A fresh attempt alone bootstraps identity; recovery above never does.
      let sessionMarker: string | null = null;
      await postJson<void>("/api/session", {}, { onResponse: (response) => { sessionMarker = response.headers.get("Checkout-Session"); } });
      if (!sessionMarker || !/^[0-9a-f]{64}$/.test(sessionMarker)) throw new Error("Checkout identity could not be verified. No order was submitted.");
      const saved: PendingCheckoutAttempt = { key: crypto.randomUUID(), body, sessionMarker };
      if (!saveAttempt(saved)) {
        setMessage("Your browser cannot store safe checkout recovery data. Enable session storage before placing an order. No order was submitted.");
        setBusy(false);
        return;
      }
      autoStarted.current = true;
      await sendAttempt(saved);
    } catch (error) {
      setBusy(false);
      setMessage(error instanceof Error ? error.message : "We couldn't start checkout. No order was submitted.");
      window.requestAnimationFrame(() => errorRef.current?.focus());
    }
  }

  function abandon() {
    if (cart.busy || !window.confirm("This does not cancel an order that may already have completed. Starting again could create another purchase. Abandon this saved checkout?")) return;
    if (!clearAttempt()) return;
    setSessionLost(false);
    setMessage("Saved checkout abandoned. It did not cancel any earlier order. Review your cart before placing a new purchase.");
    refresh();
  }

  if (!hydrated) return <p className="py-12 text-sm muted" role="status">Restoring checkout…</p>;
  if (!cart.items.length && !attempt) return <div className="border-y border-ink/15 py-14"><h2 className="display-font text-3xl">Your cart is ready for a new beginning.</h2><p className="mt-4 text-sm muted">Add an item to the collection before checking out.</p><Link href="/#catalog" className="button-primary mt-8">Explore the collection <ArrowIcon /></Link></div>;

  const errorMessage = message || quoteError;
  return <>
    {cart.notice && <p className="notice mb-6" role="status">{cart.notice}</p>}
    {errorMessage && <div ref={errorRef} tabIndex={-1} role={cart.busy ? "status" : "alert"} className={`notice mb-7 ${cart.busy ? "" : "notice-error"}`}>{errorMessage}{quoteError && !attempt && <button className="ml-3 underline" onClick={refresh}>Check again</button>}</div>}
    {attempt ? <div className="grid gap-10 lg:grid-cols-[1fr_360px]"><section className="border border-ink/15 bg-white/40 p-7 sm:p-10"><p className="eyebrow text-clay">Your place is saved</p><h2 className="display-font mt-4 text-3xl">Let’s finish this safely.</h2><p className="mt-5 text-sm leading-7 muted">Your cart and contact details are frozen for this checkout. We will reuse the original request and its duplicate-order protection each time you retry.</p><p className="mt-5 text-sm">{attempt.body.items.reduce((sum, item) => sum + item.quantity, 0)} items · Original total {money(attempt.body.items.reduce((sum, item) => sum + item.quantity * item.expectedUnitPriceMinor, 0))}</p><div className="mt-8 flex flex-wrap gap-4"><button className="button-primary" disabled={cart.busy || sessionLost} onClick={() => void sendAttempt(attempt)}>{cart.busy ? "Confirming…" : "Retry saved checkout"}</button><button className="button-secondary" disabled={cart.busy} onClick={abandon}>Abandon saved checkout</button></div><p className="mt-5 text-xs leading-6 muted">Abandoning this attempt does not cancel an order that may already have completed.</p></section><aside className="self-start bg-mist p-7"><p className="eyebrow mb-4">A note on recovery</p><p className="text-sm leading-7 muted">Keep using this browser and its cookies. An order confirmation belongs to the browser identity used to place it. Losing that cookie prevents recovery.</p></aside></div> : <div className="grid gap-10 lg:grid-cols-[1fr_360px] lg:gap-14">
      <div><p className="notice mb-8">For this demo, use fictional contact and US address details. No payment is collected, no products ship, and no confirmation email is sent.</p>
        <form id="checkout-form" ref={formRef} onSubmit={submit} className="space-y-10">
          <fieldset disabled={cart.busy}><legend className="display-font mb-6 text-2xl">01. A way to reach you</legend><div className="grid gap-5 sm:grid-cols-2"><FormField label="Full name" name="customer.name" errors={fieldErrors} autoComplete="name" required maxLength={MAX_CUSTOMER_NAME_LENGTH} defaultValue={formValues?.customer.name} /><FormField label="Email address" name="customer.email" errors={fieldErrors} type="email" autoComplete="email" required maxLength={MAX_EMAIL_LENGTH} defaultValue={formValues?.customer.email} /></div></fieldset>
          <fieldset disabled={cart.busy}><legend className="display-font mb-6 text-2xl">02. Your demo address</legend><div className="space-y-5"><FormField label="Street address" name="shippingAddress.line1" errors={fieldErrors} autoComplete="address-line1" required maxLength={MAX_ADDRESS_LINE_LENGTH} defaultValue={formValues?.shippingAddress.line1} /><FormField label="Apartment, suite, etc. (optional)" name="shippingAddress.line2" errors={fieldErrors} autoComplete="address-line2" maxLength={MAX_ADDRESS_LINE_LENGTH} defaultValue={formValues?.shippingAddress.line2} /><div className="grid gap-5 sm:grid-cols-2"><FormField label="City" name="shippingAddress.city" errors={fieldErrors} autoComplete="address-level2" required maxLength={MAX_CITY_LENGTH} defaultValue={formValues?.shippingAddress.city} /><FormField label="ZIP code" name="shippingAddress.postalCode" errors={fieldErrors} autoComplete="postal-code" required pattern="[0-9]{5}(-[0-9]{4})?" title="Use a 5-digit US ZIP code or ZIP+4, for example 10001 or 10001-1234." maxLength={10} defaultValue={formValues?.shippingAddress.postalCode} /></div><div><label htmlFor="country" className="field-label">Country</label><input id="country" value="United States" readOnly className="field" /><p className="mt-2 text-[11px] muted">US addresses only for this demo.</p></div></div></fieldset>
          {Object.keys(fieldErrors).some((key) => key.startsWith("items")) && <p className="notice notice-error">Please review your cart quantities before trying again.</p>}
        </form>
        <Link href="/cart" className="mt-8 inline-block text-xs underline underline-offset-4">← Return to your cart</Link>
      </div>
      <OrderSummary quote={quote} loading={loading}>
        {quote && <ul className="mb-7 space-y-3 border-b border-ink/15 pb-5 text-xs">{quote.items.map((item) => <li key={item.productId} className="flex justify-between gap-4"><span>{item.quantity} × {item.product?.name ?? "Unavailable product"}</span><span className="whitespace-nowrap">{item.lineTotalMinor === null ? "—" : money(item.lineTotalMinor)}</span></li>)}</ul>}
        <button type="submit" form="checkout-form" className="button-primary w-full" disabled={!quote?.canCheckout || loading || cart.busy}>{cart.busy ? "Preparing checkout…" : "Place simulated order"}<ArrowIcon /></button>
        {!quote?.canCheckout && !!quote && <Link href="/cart" className="mt-4 block text-center text-xs underline underline-offset-4">Update your cart</Link>}
      </OrderSummary>
    </div>}
  </>;
}
