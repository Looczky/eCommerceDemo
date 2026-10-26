"use client";

import { useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { CatalogFilters, CategoryDto } from "@/contracts/catalog";

export function CatalogFilterForm({ filters, categories }: { filters: CatalogFilters; categories: CategoryDto[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    for (const name of ["q", "category", "sort"] as const) {
      const value = String(data.get(name) ?? "").trim();
      if (value) params.set(name, value);
    }
    for (const name of ["minPrice", "maxPrice"] as const) {
      const value = String(data.get(name) ?? "").trim();
      if (value) params.set(name, String(Math.round(Number(value) * 100)));
    }
    if (data.get("inStock")) params.set("inStock", "true");
    params.set("pageSize", String(filters.pageSize));
    startTransition(() => router.push(`/?${params.toString()}#catalog`));
  }
  return <form onSubmit={submit} className="mb-8 border-y border-ink/15 py-5" aria-label="Search and filter products">
    <div className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_.7fr_.7fr_1fr_auto]">
      <div><label htmlFor="catalog-search" className="field-label">Find your everyday essential</label><input id="catalog-search" className="field" type="search" name="q" placeholder="Search the collection…" maxLength={100} defaultValue={filters.q} /></div>
      <div><label htmlFor="catalog-category" className="field-label">Category</label><select id="catalog-category" className="field" name="category" defaultValue={filters.category ?? ""}><option value="">All categories</option>{categories.map((category) => <option key={category.id} value={category.slug}>{category.name}</option>)}</select></div>
      <div><label htmlFor="min-price" className="field-label">Min price ($)</label><input id="min-price" className="field" name="minPrice" type="number" min="0" max="1000" step="0.01" placeholder="0" defaultValue={filters.minPrice === undefined ? "" : filters.minPrice / 100} /></div>
      <div><label htmlFor="max-price" className="field-label">Max price ($)</label><input id="max-price" className="field" name="maxPrice" type="number" min="0" max="1000" step="0.01" placeholder="1,000" defaultValue={filters.maxPrice === undefined ? "" : filters.maxPrice / 100} /></div>
      <div><label htmlFor="catalog-sort" className="field-label">Sort by</label><select id="catalog-sort" className="field" name="sort" defaultValue={filters.sort}><option value="name-asc">Name, A–Z</option><option value="price-asc">Price, low to high</option><option value="price-desc">Price, high to low</option></select></div>
      <button className="button-primary min-h-11.5" type="submit" disabled={pending}>{pending ? "Updating…" : "Apply"}</button>
    </div>
    <div className="mt-4 flex items-center justify-between gap-4 text-xs"><label className="flex items-center gap-2"><input type="checkbox" name="inStock" defaultChecked={filters.inStock} className="h-4 w-4 accent-ink" /> In stock only</label><Link href="/#catalog" className="underline underline-offset-4">Clear filters</Link></div>
  </form>;
}
