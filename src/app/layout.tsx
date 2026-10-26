import type { Metadata } from "next";
import Link from "next/link";
import { CartProvider } from "@/hooks/use-cart";
import { SiteHeader } from "@/components/site-header";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Form & Field — Considered essentials", template: "%s | Form & Field" },
  description: "Considered essentials for your home, work, and everyday adventures. A simulated shopping demo.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en"><body><CartProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4">Skip to content</a>
      <div className="bg-ink px-4 py-2.5 text-center text-[10px] tracking-[.12em] text-white">THOUGHTFUL THINGS, EVERYDAY. <span className="mx-2 opacity-40">/</span> A SIMULATED SHOPPING EXPERIENCE</div>
      <SiteHeader />
      {children}
      <footer className="mt-24 border-t border-ink/15">
        <div className="container-shell grid gap-10 py-12 md:grid-cols-[1fr_auto]">
          <div><Link href="/" className="text-xl font-semibold tracking-[-.06em]">FORM <span className="display-font italic">&</span> FIELD<span className="ml-1 text-clay">.</span></Link><p className="mt-3 max-w-sm text-sm leading-6 muted">A little less, a little better.<br />Useful things for a life well lived.</p></div>
          <div className="flex gap-12 text-sm"><div><p className="eyebrow mb-4">Explore</p><Link href="/" className="block py-1">The collection</Link><Link href="/cart" className="block py-1">Your cart</Link></div><div><p className="eyebrow mb-4">The details</p><p className="max-w-48 text-xs leading-6 muted">Demo store. No payments, shipments, or emails are sent. Please use fictional details.</p></div></div>
        </div>
        <div className="container-shell flex flex-wrap justify-between gap-3 border-t border-ink/10 py-5 text-[11px] muted"><span>© {new Date().getFullYear()} Form & Field · E-commerce demo</span><span>USD · US addresses · $0 demo shipping & tax</span></div>
      </footer>
    </CartProvider></body></html>
  );
}
