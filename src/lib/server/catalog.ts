import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { PRODUCT_SORTS, type CatalogFilters, type CategoriesResponse, type ProductDetailDto, type ProductSummaryDto, type ProductsResponse } from "@/contracts/catalog";
import { DEFAULT_PAGE, DEFAULT_PAGE_SIZE, MAX_CATEGORY_SLUG_LENGTH, MAX_PAGE, MAX_PAGE_SIZE, MAX_PRODUCT_SLUG_LENGTH, MAX_SEARCH_LENGTH, MAX_UNIT_PRICE_MINOR } from "@/contracts/limits";
import { invalid } from "./errors";
import { SLUG_PATTERN } from "./validation";

type ProductWithCategory = Prisma.ProductGetPayload<{ include: { category: true } }>;

export function productSummary(product: ProductWithCategory): ProductSummaryDto {
  return {
    id: product.id, slug: product.slug, name: product.name,
    imageUrl: product.imageUrl, imageAlt: product.imageAlt,
    category: { id: product.category.id, slug: product.category.slug, name: product.category.name },
    unitPriceMinor: product.unitPriceMinor, currency: "USD",
    stockQuantity: product.stockQuantity, inStock: product.stockQuantity > 0,
  };
}

export function parseCatalogFilters(params: URLSearchParams): CatalogFilters {
  const known = ["q", "category", "minPrice", "maxPrice", "inStock", "sort", "page", "pageSize"];
  for (const key of params.keys()) {
    if (!known.includes(key)) invalid(key, "Unknown query parameter.");
    if (params.getAll(key).length !== 1) invalid(key, "Query parameter must appear once.");
  }
  const numeric = (key: string, min: number, max: number, fallback?: number): number | undefined => {
    const value = params.get(key);
    if (value === null) return fallback;
    if (!/^\d+$/.test(value)) invalid(key, "Must be a full integer value.");
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) invalid(key, `Must be from ${min} through ${max}.`);
    return parsed;
  };
  const q = (params.get("q") ?? "").trim();
  if (q.length > MAX_SEARCH_LENGTH) invalid("q", `Use at most ${MAX_SEARCH_LENGTH} characters.`);
  const category = params.get("category") ?? undefined;
  if (category !== undefined && (category.length > MAX_CATEGORY_SLUG_LENGTH || !SLUG_PATTERN.test(category))) invalid("category", "Use a valid category slug.");
  const minPrice = numeric("minPrice", 0, MAX_UNIT_PRICE_MINOR);
  const maxPrice = numeric("maxPrice", 0, MAX_UNIT_PRICE_MINOR);
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) invalid("maxPrice", "Maximum price must be at least the minimum price.");
  const stock = params.get("inStock");
  if (stock !== null && stock !== "true" && stock !== "false") invalid("inStock", "Must be true or false.");
  const sort = params.get("sort") ?? "name-asc";
  if (!PRODUCT_SORTS.includes(sort as (typeof PRODUCT_SORTS)[number])) invalid("sort", "Choose a supported sort order.");
  return {
    q, category, minPrice, maxPrice, inStock: stock === "true",
    sort: sort as CatalogFilters["sort"],
    page: numeric("page", 1, MAX_PAGE, DEFAULT_PAGE)!,
    pageSize: numeric("pageSize", 1, MAX_PAGE_SIZE, DEFAULT_PAGE_SIZE)!,
  };
}

export async function listCategories(): Promise<CategoriesResponse> {
  const items = await getDb().category.findMany({
    where: { products: { some: { isActive: true } } },
    select: { id: true, slug: true, name: true },
    orderBy: [{ name: "asc" }, { id: "asc" }],
  });
  return { items };
}

export async function listProducts(filters: CatalogFilters): Promise<ProductsResponse> {
  // Prisma's contains uses LIKE. Escape its pattern metacharacters for literal search.
  const search = filters.q.replace(/[\\%_]/g, "\\$&");
  const where: Prisma.ProductWhereInput = {
    isActive: true,
    ...(filters.category ? { category: { slug: filters.category } } : {}),
    ...(filters.inStock ? { stockQuantity: { gt: 0 } } : {}),
    ...((filters.minPrice !== undefined || filters.maxPrice !== undefined) ? { unitPriceMinor: { gte: filters.minPrice, lte: filters.maxPrice } } : {}),
    ...(search ? { OR: [{ name: { contains: search, mode: "insensitive" } }, { description: { contains: search, mode: "insensitive" } }] } : {}),
  };
  const orderBy: Prisma.ProductOrderByWithRelationInput[] = filters.sort === "name-asc"
    ? [{ name: "asc" }, { id: "asc" }]
    : [{ unitPriceMinor: filters.sort === "price-asc" ? "asc" : "desc" }, { id: "asc" }];
  const [totalItems, products] = await getDb().$transaction([
    getDb().product.count({ where }),
    getDb().product.findMany({ where, include: { category: true }, orderBy, skip: (filters.page - 1) * filters.pageSize, take: filters.pageSize }),
  ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
  return { items: products.map(productSummary), pagination: { page: filters.page, pageSize: filters.pageSize, totalItems, totalPages: Math.ceil(totalItems / filters.pageSize) } };
}

export async function getProductBySlug(slug: string): Promise<ProductDetailDto | null> {
  if (slug.length > MAX_PRODUCT_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) return null;
  const product = await getDb().product.findUnique({ where: { slug }, include: { category: true } });
  return product?.isActive ? { ...productSummary(product), sku: product.sku, description: product.description } : null;
}
