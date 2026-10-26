import "server-only";
import { createHash } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import type { CheckoutRequest, OrderConfirmationDto } from "@/contracts/checkout";
import { getDb } from "@/lib/db";
import { checkedTotal } from "./cart";
import { ApiError, isTransientDatabaseError } from "./errors";
import { guestHash, requireGuestHash } from "./guest";
import { parseCheckoutRequest, UUID_PATTERN } from "./validation";

const orderInclude = { items: { orderBy: { productId: "asc" as const } } };
type SavedOrder = Prisma.OrderGetPayload<{ include: typeof orderInclude }>;
type LockedProduct = { id: string; name: string; sku: string; unitPriceMinor: number; stockQuantity: number; isActive: boolean; currency: string };

function confirmation(order: SavedOrder): OrderConfirmationDto {
  return {
    id: order.id, status: "SIMULATED_CONFIRMED", createdAt: order.createdAt.toISOString(), currency: "USD",
    items: order.items.map((item) => ({ productId: item.productId, productName: item.productName, sku: item.sku, quantity: item.quantity, unitPriceMinor: item.unitPriceMinor, lineTotalMinor: item.lineTotalMinor })),
    subtotalMinor: order.subtotalMinor, shippingMinor: 0, taxMinor: 0, totalMinor: order.totalMinor,
  };
}

export function checkoutRequestHash(request: CheckoutRequest): string {
  return createHash("sha256").update(JSON.stringify({
    items: [...request.items].sort((a, b) => a.productId.localeCompare(b.productId)).map((item) => ({ productId: item.productId, quantity: item.quantity, expectedUnitPriceMinor: item.expectedUnitPriceMinor })),
    customer: { name: request.customer.name, email: request.customer.email },
    shippingAddress: { line1: request.shippingAddress.line1, line2: request.shippingAddress.line2 ?? "", city: request.shippingAddress.city, postalCode: request.shippingAddress.postalCode, countryCode: request.shippingAddress.countryCode },
  })).digest("hex");
}

function replay(order: SavedOrder, hash: string): { order: OrderConfirmationDto; replayed: true } {
  if (order.requestHash !== hash) throw new ApiError("IDEMPOTENCY_CONFLICT", "This submission key was already used for a different checkout.");
  return { order: confirmation(order), replayed: true };
}

function isIdempotencyViolation(error: unknown): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== "P2002") return false;
  const target = error.meta?.target;
  if (Array.isArray(target)) return target.length === 2 && target.includes("guestTokenHash") && target.includes("idempotencyKey");
  if (typeof target === "string") return target === "Order_guestTokenHash_idempotencyKey_key";
  // Driver adapters may expose PostgreSQL constraint metadata instead of target.
  const metadata = error.meta as { driverAdapterError?: { cause?: { constraint?: { fields?: string[]; name?: string; index?: string } } } } | undefined;
  const constraint = metadata?.driverAdapterError?.cause?.constraint;
  return constraint?.index === "Order_guestTokenHash_idempotencyKey_key" || constraint?.name === "Order_guestTokenHash_idempotencyKey_key" || (constraint?.fields?.length === 2 && constraint.fields.includes("guestTokenHash") && constraint.fields.includes("idempotencyKey")) === true;
}

export async function getOrderForGuest(orderId: string, rawGuestToken: string | undefined): Promise<OrderConfirmationDto | null> {
  const hash = guestHash(rawGuestToken);
  if (!hash || !UUID_PATTERN.test(orderId)) return null;
  const order = await getDb().order.findFirst({ where: { id: orderId.toLowerCase(), guestTokenHash: hash }, include: orderInclude });
  return order ? confirmation(order) : null;
}

export async function createOrder(request: CheckoutRequest, key: string, rawGuestToken: string | undefined): Promise<{ order: OrderConfirmationDto; replayed: boolean }> {
  const guestTokenHash = requireGuestHash(rawGuestToken);
  const body = parseCheckoutRequest(request);
  const requestHash = checkoutRequestHash(body);
  const db = getDb();
  const identity = { guestTokenHash, idempotencyKey: key };
  const findExisting = () => db.order.findUnique({ where: { guestTokenHash_idempotencyKey: identity }, include: orderInclude });
  const existing = await findExisting();
  if (existing) return replay(existing, requestHash);
  const sortedItems = [...body.items].sort((a, b) => a.productId.localeCompare(b.productId));

  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const order = await db.$transaction(async (tx) => {
        const header = await tx.order.create({ data: {
          ...identity, requestHash, status: "SIMULATED_CONFIRMED", currency: "USD",
          subtotalMinor: 0, shippingMinor: 0, taxMinor: 0, totalMinor: 0,
          customerName: body.customer.name, customerEmail: body.customer.email,
          shippingLine1: body.shippingAddress.line1, shippingLine2: body.shippingAddress.line2 ?? "",
          shippingCity: body.shippingAddress.city, shippingPostalCode: body.shippingAddress.postalCode, shippingCountryCode: "US",
        } });
        const products = await tx.$queryRaw<LockedProduct[]>(Prisma.sql`
          SELECT "id", "name", "sku", "unitPriceMinor", "stockQuantity", "isActive", "currency"
          FROM "Product" WHERE "id" IN (${Prisma.join(sortedItems.map((item) => Prisma.sql`${item.productId}::uuid`))})
          ORDER BY "id" FOR UPDATE
        `);
        const byId = new Map(products.map((product) => [product.id, product]));
        const unavailable = sortedItems.filter((item) => !byId.get(item.productId)?.isActive);
        if (unavailable.length) throw new ApiError("PRODUCT_UNAVAILABLE", "Some products are no longer available.", { details: { productIds: unavailable.map((item) => item.productId) } });
        const changed = sortedItems.filter((item) => byId.get(item.productId)!.unitPriceMinor !== item.expectedUnitPriceMinor);
        if (changed.length) throw new ApiError("PRICE_CHANGED", "Prices changed. Review an updated cart before checkout.", { details: { items: changed.map((item) => ({ productId: item.productId, expectedUnitPriceMinor: item.expectedUnitPriceMinor, currentUnitPriceMinor: byId.get(item.productId)!.unitPriceMinor })) } });
        const insufficient = sortedItems.filter((item) => byId.get(item.productId)!.stockQuantity < item.quantity);
        if (insufficient.length) throw new ApiError("INSUFFICIENT_STOCK", "Some quantities are no longer available.", { details: { items: insufficient.map((item) => ({ productId: item.productId, requestedQuantity: item.quantity, availableQuantity: byId.get(item.productId)!.stockQuantity })) } });
        const rows = sortedItems.map((item) => {
          const product = byId.get(item.productId)!;
          return { orderId: header.id, productId: product.id, productName: product.name, sku: product.sku, quantity: item.quantity, unitPriceMinor: product.unitPriceMinor, lineTotalMinor: checkedTotal(product.unitPriceMinor * item.quantity) };
        });
        const subtotalMinor = checkedTotal(rows.reduce((sum, row) => sum + row.lineTotalMinor, 0));
        for (const item of sortedItems) await tx.product.update({ where: { id: item.productId }, data: { stockQuantity: { decrement: item.quantity } } });
        await tx.orderItem.createMany({ data: rows });
        return tx.order.update({ where: { id: header.id }, data: { subtotalMinor, totalMinor: subtotalMinor }, include: orderInclude });
      }, { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted, maxWait: 5_000, timeout: 10_000 });
      return { order: confirmation(order), replayed: false };
    } catch (error) {
      if (isIdempotencyViolation(error)) {
        const saved = await findExisting();
        if (saved) return replay(saved, requestHash);
        throw new ApiError("SERVICE_UNAVAILABLE", "Checkout result is temporarily unavailable. Retry with the same submission key.");
      }
      if (!isTransientDatabaseError(error)) throw error;
      if (attempt === 2) throw new ApiError("SERVICE_UNAVAILABLE", "Checkout is temporarily unavailable. Retry with the same submission key.");
      await new Promise((resolve) => setTimeout(resolve, 30 * (attempt + 1)));
      const saved = await findExisting();
      if (saved) return replay(saved, requestHash);
    }
  }
  throw new ApiError("SERVICE_UNAVAILABLE", "Checkout is temporarily unavailable. Retry with the same submission key.");
}
