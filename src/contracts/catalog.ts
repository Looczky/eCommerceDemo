/** Public wire types only. Runtime validation belongs to the server. */
export type Currency = "USD";
export type CategoryDto = { id: string; slug: string; name: string };
export type ProductSummaryDto = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string;
  imageAlt: string;
  category: CategoryDto;
  unitPriceMinor: number;
  currency: Currency;
  stockQuantity: number;
  inStock: boolean;
};
export type ProductDetailDto = ProductSummaryDto & { sku: string; description: string };
export const PRODUCT_SORTS = ["name-asc", "price-asc", "price-desc"] as const;
export type ProductSort = (typeof PRODUCT_SORTS)[number];
/** Parsed, validated filters; URL values must be validated before constructing. */
export type CatalogFilters = {
  q: string;
  category?: string;
  minPrice?: number;
  maxPrice?: number;
  inStock: boolean;
  sort: ProductSort;
  page: number;
  pageSize: number;
};
export type PaginationDto = { page: number; pageSize: number; totalItems: number; totalPages: number };
export type CategoriesResponse = { items: CategoryDto[] };
export type ProductsResponse = { items: ProductSummaryDto[]; pagination: PaginationDto };
export type ProductResponse = { product: ProductDetailDto };
