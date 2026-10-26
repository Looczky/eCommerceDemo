import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductBySlug } from "@/lib/server/catalog";
import { AddToCart } from "@/components/add-to-cart";
import { money } from "@/components/format";

export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  return <main id="main" className="container-shell">
    <nav aria-label="Breadcrumb" className="flex flex-wrap gap-2 py-7 text-xs muted"><Link href="/">The collection</Link><span aria-hidden="true">/</span><Link href={`/?category=${product.category.slug}#catalog`}>{product.category.name}</Link><span aria-hidden="true">/</span><span aria-current="page">{product.name}</span></nav>
    <div className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-20">
      <div className="relative aspect-square bg-mist"><Image src={product.imageUrl} alt={product.imageAlt} fill priority sizes="(max-width: 1024px) 100vw, 55vw" className="object-cover" /></div>
      <div className="self-center py-3"><p className="eyebrow text-clay">{product.category.name}</p><h1 className="display-font mt-5 text-4xl tracking-[-.03em] sm:text-5xl">{product.name}</h1><p className="mt-5 text-2xl">{money(product.unitPriceMinor)} <span className="ml-2 text-xs muted">USD</span></p><p className="my-7 whitespace-pre-line text-sm leading-8 muted">{product.description}</p><p className="mb-6 flex items-center gap-2 text-xs"><span className={`h-1.5 w-1.5 rounded-full ${product.inStock ? "bg-ink" : "bg-clay"}`} />{product.inStock ? `${product.stockQuantity} available · Ready for your everyday` : "Currently out of stock"}</p><AddToCart product={product} />
        <div className="mt-7 border-t border-ink/15 text-xs"><details className="border-b border-ink/15 py-4"><summary className="font-medium">The thoughtful details</summary><p className="pt-4 leading-7 muted">Product reference: {product.sku}. Carefully selected as part of our {product.category.name.toLowerCase()} collection. Product illustrations are original demo artwork.</p></details><details className="border-b border-ink/15 py-4"><summary className="font-medium">About this demo</summary><p className="pt-4 leading-7 muted">Shipping and tax are $0 in this US-only demo. Checkout is simulated: no payment is collected and no products are shipped. Please enter fictional contact information.</p></details></div>
      </div>
    </div>
    <Link href="/#catalog" className="mt-12 inline-block text-sm underline underline-offset-4">← Back to the collection</Link>
  </main>;
}
