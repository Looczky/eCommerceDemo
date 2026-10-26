import "server-only";
import type { CartItem, CartQuoteDto, QuoteLineDto } from "@/contracts/cart";
import { MAX_SUBTOTAL_MINOR } from "@/contracts/limits";
import { getDb } from "@/lib/db";
import { productSummary } from "./catalog";
import { ApiError } from "./errors";

export function checkedTotal(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0 || value > MAX_SUBTOTAL_MINOR) throw new ApiError("INTERNAL_ERROR", "Order amount is outside the supported range.");
  return value;
}

export async function quoteCart(items: CartItem[]): Promise<CartQuoteDto> {
  const products = items.length ? await getDb().product.findMany({ where: { id: { in: items.map((item) => item.productId) }, isActive: true }, include: { category: true } }) : [];
  const byId = new Map(products.map((product) => [product.id, product]));
  const lines: QuoteLineDto[] = items.map((item) => {
    const product = byId.get(item.productId);
    if (!product) return { ...item, product: null, lineTotalMinor: null, issue: "PRODUCT_UNAVAILABLE" };
    return { ...item, product: productSummary(product), lineTotalMinor: checkedTotal(product.unitPriceMinor * item.quantity), issue: product.stockQuantity < item.quantity ? "INSUFFICIENT_STOCK" : null };
  });
  const valid = lines.every((line) => line.issue === null);
  const subtotalMinor = valid ? checkedTotal(lines.reduce((sum, line) => sum + (line.lineTotalMinor ?? 0), 0)) : null;
  return { items: lines, currency: "USD", subtotalMinor, shippingMinor: 0, taxMinor: 0, totalMinor: subtotalMinor, canCheckout: items.length > 0 && valid };
}
