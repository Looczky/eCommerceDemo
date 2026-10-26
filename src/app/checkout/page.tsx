import type { Metadata } from "next";
import { CheckoutView } from "@/components/checkout-view";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return <main id="main" className="container-shell py-12 sm:py-16"><p className="eyebrow text-clay">Just the essentials</p><h1 className="display-font mb-10 mt-4 text-4xl tracking-[-.03em] sm:text-5xl">A thoughtful checkout.</h1><CheckoutView /></main>;
}
