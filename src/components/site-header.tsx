"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCart } from "@/hooks/use-cart";
import { BagIcon } from "./icons";

export function SiteHeader() {
  const cart = useCart();
  const path = usePathname();
  const count = cart.items.reduce((sum, item) => sum + item.quantity, 0);
  return <header className="border-b border-ink/15 bg-paper"><div className="container-shell flex min-h-22 items-center justify-between gap-4">
    <Link href="/" aria-label="Form and Field home" className="whitespace-nowrap text-xl font-semibold tracking-[-.06em] sm:text-2xl">FORM <span className="display-font italic">&</span> FIELD<span className="ml-1 text-clay">.</span></Link>
    <nav aria-label="Main navigation" className="flex items-center gap-5 text-xs sm:gap-9 sm:text-sm"><Link href="/#catalog" className="hidden sm:block" aria-current={path === "/" ? "page" : undefined}>The collection</Link><Link href="/?category=home-living#catalog" className="hidden lg:block">For home</Link><Link href="/?category=outdoors#catalog" className="hidden lg:block">For the everyday</Link><Link href="/cart" aria-label={`Cart${cart.hydrated ? `, ${count} items` : ""}`} className="flex items-center gap-2"><BagIcon /><span>Cart</span><span className="ml-1 flex h-6 min-w-6 items-center justify-center rounded-full bg-mist px-1 text-[10px]">{cart.hydrated ? count : "—"}</span></Link></nav>
  </div></header>;
}
