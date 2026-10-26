import Image from "next/image";
import Link from "next/link";
import { listCategories, listProducts, parseCatalogFilters } from "@/lib/server/catalog";
import { ApiError } from "@/lib/server/errors";
import { CatalogFilterForm } from "@/components/catalog-filters";
import { ProductCard } from "@/components/product-card";
import { ArrowIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const raw = await searchParams;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (Array.isArray(value)) value.forEach((item) => params.append(key, item));
    else if (value !== undefined) params.set(key, value);
  }
  let filters;
  try { filters = parseCatalogFilters(params); }
  catch (error) {
    if (!(error instanceof ApiError) || error.code !== "VALIDATION_ERROR") throw error;
    return <main id="main" className="container-shell py-20"><p className="eyebrow">The collection</p><h1 className="display-font mt-4 text-4xl">Let’s adjust those filters.</h1><p className="mt-4 max-w-xl muted">{error.message}</p><Link href="/" className="button-primary mt-8">Reset search <ArrowIcon /></Link></main>;
  }
  const [products, categories] = await Promise.all([listProducts(filters), listCategories()]);
  function pageLink(page: number) { const next = new URLSearchParams(params); next.set("page", String(page)); return `/?${next.toString()}#catalog`; }
  return <main id="main">
    <section className="container-shell grid gap-0 py-8 md:grid-cols-[1.05fr_1fr] md:py-12">
      <div className="flex flex-col justify-center bg-mist px-7 py-12 sm:px-12 lg:px-16 lg:py-16">
        <p className="eyebrow mb-7 flex items-center gap-3"><span className="h-px w-8 bg-clay" /> For the way you live</p>
        <h1 className="display-font max-w-lg text-[clamp(2.8rem,5.8vw,5.1rem)] leading-[1.05] tracking-[-.04em]">Good things.<br /><span className="italic">Every day.</span></h1>
        <p className="mt-6 max-w-sm text-sm leading-7 muted">Considered essentials for your home, your work, and everything in between. Made for the moments that matter.</p>
        <a href="#catalog" className="button-primary mt-8 self-start">Explore the collection <ArrowIcon /></a>
        <p className="mt-10 text-[10px] tracking-[.13em] muted">SIMPLE FORMS. LASTING PURPOSE.</p>
      </div>
      <div className="relative min-h-80 overflow-hidden bg-[#e5dfd0] md:min-h-120">
        <Image src="/products/stoneware-mug.svg" alt="A thoughtfully shaped stoneware mug" fill priority sizes="(max-width: 768px) 100vw, 50vw" className="object-cover" />
        <div className="absolute bottom-5 left-5 right-5 flex items-center justify-between border border-white/60 bg-paper/90 px-5 py-4 backdrop-blur-sm"><div><p className="eyebrow text-[9px] muted">Everyday rituals</p><p className="display-font mt-1 text-xl">A slower kind of morning.</p></div><span className="text-[11px] muted">01 / 04</span></div>
      </div>
    </section>
    <div className="container-shell mb-14 grid gap-4 border-y border-ink/15 py-5 text-center text-[10px] uppercase tracking-[.13em] sm:grid-cols-3"><span>Thoughtfully selected</span><span className="sm:border-x sm:border-ink/15">Useful by nature</span><span>Designed for everyday life</span></div>
    <section id="catalog" className="container-shell" aria-labelledby="catalog-title">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-5"><div><p className="eyebrow mb-3 text-clay">Less, but better</p><h2 id="catalog-title" className="display-font text-4xl tracking-[-.03em] sm:text-5xl">The collection</h2></div><p className="max-w-xs text-sm leading-6 muted">Thoughtful objects. A place in your day.<br />Find something worth keeping.</p></div>
      <CatalogFilterForm key={params.toString()} filters={filters} categories={categories.items} />
      <div className="mb-6 flex justify-between text-xs muted"><p aria-live="polite">{products.pagination.totalItems} {products.pagination.totalItems === 1 ? "essential" : "essentials"}{filters.q ? ` matching “${filters.q}”` : " to discover"}</p><span>Prices in USD</span></div>
      {products.items.length ? <div className="grid grid-cols-2 gap-x-5 gap-y-10 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-7">{products.items.map((product) => <ProductCard key={product.id} product={product} />)}</div> : <div className="border border-ink/15 bg-white/40 px-6 py-20 text-center"><p className="display-font text-3xl">A little too specific?</p><p className="mt-3 text-sm muted">No products matched these filters. Try a broader search.</p><Link href="/#catalog" className="button-secondary mt-7">See the whole collection</Link></div>}
      {products.pagination.totalPages > 1 && <nav aria-label="Product pagination" className="mt-12 flex items-center justify-center gap-6 text-sm">{filters.page > 1 ? <Link href={pageLink(filters.page - 1)} className="button-secondary">Previous</Link> : <span className="button-secondary opacity-40" aria-disabled="true">Previous</span>}<span>Page {filters.page} of {products.pagination.totalPages}</span>{filters.page < products.pagination.totalPages ? <Link href={pageLink(filters.page + 1)} className="button-secondary">Next <ArrowIcon /></Link> : <span className="button-secondary opacity-40" aria-disabled="true">Next</span>}</nav>}
    </section>
    <section className="container-shell mt-20"><div className="grid gap-8 bg-ink px-7 py-12 text-paper md:grid-cols-[1fr_1fr] md:px-14"><div><p className="eyebrow mb-5 text-paper/60">Our point of view</p><h2 className="display-font max-w-md text-4xl leading-tight">Room for fewer things.<br /><span className="italic">More life.</span></h2></div><p className="max-w-lg self-center text-sm leading-8 text-paper/75">We believe the things you live with should earn their place. A favorite mug. A bag that goes everywhere. Objects with a quiet sense of purpose, ready to become part of your everyday.</p></div></section>
  </main>;
}
