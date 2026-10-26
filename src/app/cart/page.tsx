import type { Metadata } from "next";
import { CartView } from "@/components/cart-view";

export const metadata: Metadata = { title: "Your cart" };

export default function CartPage() {
  return <main id="main" className="container-shell py-12 sm:py-16"><p className="eyebrow text-clay">Good things, gathered</p><h1 className="display-font mb-10 mt-4 text-4xl tracking-[-.03em] sm:text-5xl">Your cart</h1><CartView /></main>;
}
