import type { Currency, ProductSummaryDto } from "./catalog";

export type CartItem = { productId: string; quantity: number };
export type StoredCart = { version: 1; items: CartItem[]; completedOrderIds?: string[] };
export type CartQuoteRequest = { items: CartItem[] };
export type QuoteIssue = "PRODUCT_UNAVAILABLE" | "INSUFFICIENT_STOCK";
export type QuoteLineDto = {
  productId: string;
  quantity: number;
  product: ProductSummaryDto | null;
  lineTotalMinor: number | null;
  issue: QuoteIssue | null;
};
export type CartQuoteDto = {
  items: QuoteLineDto[];
  currency: Currency;
  subtotalMinor: number | null;
  shippingMinor: 0;
  taxMinor: 0;
  totalMinor: number | null;
  canCheckout: boolean;
};
export type CartQuoteResponse = { quote: CartQuoteDto };
