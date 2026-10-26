import Link from "next/link";
import Image from "next/image";
import type { ProductSummaryDto } from "@/contracts/catalog";
import { money } from "./format";
import { ArrowIcon } from "./icons";

export function ProductCard({ product }: { product: ProductSummaryDto }) {
  return <article className="product-card group">
    <Link href={`/products/${product.slug}`} className="relative mb-4 block aspect-[4/4.5] overflow-hidden bg-[#eeeee6]" aria-label={`View ${product.name}`}>
      <Image src={product.imageUrl} alt={product.imageAlt} fill sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw" className="product-art object-cover" />
      {!product.inStock && <span className="absolute left-3 top-3 bg-paper px-2 py-1 text-[10px] uppercase tracking-wider">Currently sold out</span>}
      <span className="absolute bottom-3 right-3 flex h-9 w-9 items-center justify-center rounded-full bg-paper opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100"><ArrowIcon /></span>
    </Link>
    <p className="mb-1.5 text-[10px] uppercase tracking-[.13em] muted">{product.category.name}</p>
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1"><h3 className="text-sm font-medium"><Link href={`/products/${product.slug}`}>{product.name}</Link></h3><p className="text-sm">{money(product.unitPriceMinor)}</p></div>
  </article>;
}
