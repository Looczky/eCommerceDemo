import { randomBytes, randomUUID } from "node:crypto";
import { afterEach, beforeAll, expect, it } from "vitest";
import type { CartItem } from "@/contracts/cart";
import type { CheckoutRequest } from "@/contracts/checkout";
import { getDb } from "@/lib/db";
import { quoteCart } from "@/lib/server/cart";
import { createOrder, getOrderForGuest } from "@/lib/server/orders";
import { createGuestToken, guestHash } from "@/lib/server/guest";

const db = getDb();
let counter = 0;
const fixtureIds: string[] = [];

beforeAll(async () => {
  // Clean up only QA fixtures left by earlier runs of this same test module.
  await db.product.updateMany({
    where: { slug: { startsWith: "qa-" }, sku: { startsWith: "QA-" }, description: "Independent QA fixture; contains no customer data." },
    data: { isActive: false },
  });
});

afterEach(async () => {
  if (fixtureIds.length) {
    await db.product.updateMany({ where: { id: { in: fixtureIds } }, data: { isActive: false } });
    fixtureIds.length = 0;
  }
});

async function product(options: { stock: number; active?: boolean; price?: number }) {
  const category = await db.category.findFirstOrThrow();
  const id = randomUUID();
  fixtureIds.push(id);
  const slug = `qa-${randomUUID()}`;
  return db.product.create({
    data: {
      id, sku: `QA-${id.slice(0, 8)}`, slug, name: `QA Product ${++counter}`,
      description: "Independent QA fixture; contains no customer data.",
      imageUrl: "/products/stoneware-mug.svg", imageAlt: "QA fixture illustration",
      categoryId: category.id, unitPriceMinor: options.price ?? 2375,
      stockQuantity: options.stock, isActive: options.active ?? true,
    },
  });
}

function request(items: CheckoutRequest["items"]): CheckoutRequest {
  return {
    items,
    customer: { name: "QA Customer", email: "qa@example.test" },
    shippingAddress: { line1: "123 QA Street", city: "New York", postalCode: "10001", countryCode: "US" },
  };
}

function line(id: string, quantity: number, price: number): CheckoutRequest["items"][number] {
  return { productId: id, quantity, expectedUnitPriceMinor: price };
}

function token() { return randomBytes(32).toString("base64url"); }

it("quotes mixed available, out-of-stock, missing, and inactive cart items accurately", async () => {
  const available = await product({ stock: 4, price: 2350 });
  const soldOut = await product({ stock: 1, price: 1999 });
  const inactive = await product({ stock: 9, active: false });
  const items: CartItem[] = [
    { productId: available.id, quantity: 2 },
    { productId: soldOut.id, quantity: 2 },
    { productId: randomUUID(), quantity: 1 },
    { productId: inactive.id, quantity: 1 },
  ];
  const quote = await quoteCart(items);
  expect(quote.items.map((entry) => entry.issue)).toEqual([null, "INSUFFICIENT_STOCK", "PRODUCT_UNAVAILABLE", "PRODUCT_UNAVAILABLE"]);
  expect(quote.items[0].lineTotalMinor).toBe(4700);
  expect(quote.items[1].product?.stockQuantity).toBe(1);
  expect(quote.items[2].product).toBeNull();
  expect(quote.items[3].product).toBeNull();
  expect(quote).toMatchObject({ canCheckout: false, subtotalMinor: null, totalMinor: null, shippingMinor: 0, taxMinor: 0 });
  expect(await quoteCart([])).toMatchObject({ items: [], canCheckout: false, subtotalMinor: 0, totalMinor: 0 });
});

it("rolls back every stock change and provisional order if one line cannot be fulfilled", async () => {
  const available = await product({ stock: 7, price: 1900 });
  const soldOut = await product({ stock: 0, price: 2500 });
  const owner = token();
  const key = randomUUID();
  const body = request([line(available.id, 2, 1900), line(soldOut.id, 1, 2500)]);
  await expect(createOrder(body, key, owner)).rejects.toMatchObject({ code: "INSUFFICIENT_STOCK" });
  expect((await db.product.findUniqueOrThrow({ where: { id: available.id } })).stockQuantity).toBe(7);
  expect((await db.product.findUniqueOrThrow({ where: { id: soldOut.id } })).stockQuantity).toBe(0);
  expect(await db.order.count({ where: { guestTokenHash: guestHash(owner)!, idempotencyKey: key } })).toBe(0);
});

it("allows only one order for two guests competing for the final unit", async () => {
  const scarce = await product({ stock: 1, price: 3200 });
  const attempts = [
    createOrder(request([line(scarce.id, 1, 3200)]), randomUUID(), token()),
    createOrder(request([line(scarce.id, 1, 3200)]), randomUUID(), token()),
  ];
  const results = await Promise.allSettled(attempts);
  expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
  const rejection = results.find((result) => result.status === "rejected");
  expect(rejection?.status).toBe("rejected");
  if (rejection?.status === "rejected") expect(rejection.reason).toMatchObject({ code: "INSUFFICIENT_STOCK" });
  expect((await db.product.findUniqueOrThrow({ where: { id: scarce.id } })).stockQuantity).toBe(0);
  expect(await db.orderItem.count({ where: { productId: scarce.id } })).toBe(1);
});

it("serializes concurrent exact retries and returns the immutable snapshot after product changes", async () => {
  const item = await product({ stock: 3, price: 4100 });
  const owner = token();
  const key = randomUUID();
  const body = request([line(item.id, 1, 4100)]);
  const responses = await Promise.all([
    createOrder(body, key, owner),
    createOrder(body, key, owner),
  ]);
  expect(responses.map((result) => result.replayed).sort()).toEqual([false, true]);
  expect(responses[0].order).toEqual(responses[1].order);
  expect((await db.product.findUniqueOrThrow({ where: { id: item.id } })).stockQuantity).toBe(2);

  await db.product.update({ where: { id: item.id }, data: { unitPriceMinor: 9999, stockQuantity: 0 } });
  const replay = await createOrder(body, key, owner);
  expect(replay.replayed).toBe(true);
  expect(replay.order).toEqual(responses[0].order);
  expect(replay.order.items[0]).toMatchObject({ unitPriceMinor: 4100, lineTotalMinor: 4100 });
  await expect(createOrder({ ...body, customer: { ...body.customer, name: "Altered request" } }, key, owner))
    .rejects.toMatchObject({ code: "IDEMPOTENCY_CONFLICT" });
  const persisted = await db.order.findUniqueOrThrow({ where: { id: replay.order.id } });
  expect(await getOrderForGuest(replay.order.id, owner)).toEqual(replay.order);
  expect(await getOrderForGuest(replay.order.id, token())).toBeNull();
  expect(persisted.customerEmail).toBe("qa@example.test");
});

it("stores normalized snapshots without leaking customer fields through order DTOs", async () => {
  const item = await product({ stock: 2, price: 825 });
  const owner = createGuestToken();
  const key = randomUUID();
  const body = request([line(item.id, 1, 825)]);
  body.customer = { name: "  QA Buyer ", email: " BUYER@EXAMPLE.TEST " };
  body.shippingAddress.line2 = "";
  const result = await createOrder(body, key, owner);
  expect(result.order.items[0].productName).toBe(item.name);
  expect(result.order).not.toHaveProperty("customerEmail");
  expect(result.order).not.toHaveProperty("shippingAddress");
  const stored = await db.order.findUniqueOrThrow({ where: { guestTokenHash_idempotencyKey: { guestTokenHash: guestHash(owner)!, idempotencyKey: key } } });
  expect(stored.customerName).toBe("QA Buyer");
  expect(stored.customerEmail).toBe("buyer@example.test");
});
