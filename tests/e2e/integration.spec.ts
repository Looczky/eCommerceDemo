import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { ProductsResponse } from "../../src/contracts/catalog";
import type { CheckoutRequest, OrderResponse } from "../../src/contracts/checkout";

const origin = "http://127.0.0.1:3100";

test("catalog and quote endpoints honor public wire contracts and reject invalid requests", async ({ request }) => {
  const categories = await request.get("/api/categories");
  expect(categories.status()).toBe(200);
  expect((await categories.json()).items).toHaveLength(4);
  const products = await request.get("/api/products?inStock=true&sort=price-asc&pageSize=3");
  expect(products.status()).toBe(200);
  const list: ProductsResponse = await products.json();
  expect(list.pagination).toMatchObject({ page: 1, pageSize: 3 });
  expect(list.items).toHaveLength(3);
  expect(list.items.every((item) => item.inStock && Number.isInteger(item.unitPriceMinor))).toBe(true);
  expect(list.items.map((item) => item.unitPriceMinor)).toEqual(list.items.map((item) => item.unitPriceMinor).sort((a, b) => a - b));
  const product = list.items[0];
  const detail = await request.get(`/api/products/${product.slug}`);
  expect((await detail.json()).product).toMatchObject({ ...product, description: expect.any(String), sku: expect.any(String) });
  const asset = await request.get(product.imageUrl);
  expect(asset.status()).toBe(200);
  expect(asset.headers()["content-type"]).toContain("image/svg+xml");
  for (const query of ["page=1e2", "page=1&page=2", "extra=true"]) {
    const response = await request.get(`/api/products?${query}`);
    expect(response.status()).toBe(400);
    expect((await response.json()).error.code).toBe("VALIDATION_ERROR");
  }
  // SQL wildcard characters are literal search terms, not a match-all query.
  expect((await (await request.get("/api/products?q=%25")).json()).items).toEqual([]);
  const quoteResponse = await request.post("/api/cart/quote", {
    headers: { Origin: origin }, data: { items: [{ productId: product.id, quantity: 1 }] },
  });
  expect(quoteResponse.status()).toBe(200);
  expect(quoteResponse.headers()["cache-control"]).toBe("private, no-store");
  expect((await quoteResponse.json()).quote).toMatchObject({ canCheckout: true, currency: "USD", shippingMinor: 0, taxMinor: 0, totalMinor: product.unitPriceMinor });
  const unavailable = await request.post("/api/cart/quote", {
    headers: { Origin: origin }, data: { items: [{ productId: randomUUID(), quantity: 1 }] },
  });
  expect((await unavailable.json()).quote).toMatchObject({ canCheckout: false, totalMinor: null, items: [{ product: null, issue: "PRODUCT_UNAVAILABLE" }] });
  const forbidden = await request.post("/api/session", { headers: { Origin: "https://other.example" }, data: {} });
  expect(forbidden.status()).toBe(403);
  const malformed = await request.post("/api/cart/quote", { headers: { Origin: origin }, data: { items: [{ productId: product.id, quantity: 0 }] } });
  expect(malformed.status()).toBe(400);
  const oversized = await request.post("/api/cart/quote", { headers: { Origin: origin }, data: { padding: "x".repeat(17_000) } });
  expect(oversized.status()).toBe(413);
});

test("checkout API creates authoritative snapshots, replays safely and restricts confirmation", async ({ request, playwright }) => {
  const list: ProductsResponse = await (await request.get("/api/products?inStock=true")).json();
  const product = list.items.find((item) => item.stockQuantity > 5)!;
  expect(product).toBeTruthy();
  const body: CheckoutRequest = {
    items: [{ productId: product.id, quantity: 1, expectedUnitPriceMinor: product.unitPriceMinor }],
    customer: { name: "Demo Customer", email: "demo@example.test" },
    shippingAddress: { line1: "123 Example Street", city: "New York", postalCode: "10001", countryCode: "US" },
  };
  const send = (data: unknown, key: string) => request.post("/api/orders", { headers: { Origin: origin, "Idempotency-Key": key }, data });
  const missingSession = await send(body, randomUUID());
  expect(missingSession.status()).toBe(401);
  expect((await missingSession.json()).error.code).toBe("SESSION_REQUIRED");
  const session = await request.post("/api/session", { headers: { Origin: origin }, data: {} });
  expect(session.status()).toBe(204);
  expect(session.headers()["set-cookie"]).toContain("HttpOnly");
  const tampered = await send({ ...body, totalMinor: 1 }, randomUUID());
  expect(tampered.status()).toBe(400);
  const stale = await send({ ...body, items: [{ ...body.items[0], expectedUnitPriceMinor: product.unitPriceMinor + 1 }] }, randomUUID());
  expect(stale.status()).toBe(409);
  expect((await stale.json()).error).toMatchObject({ code: "PRICE_CHANGED", details: { items: [{ currentUnitPriceMinor: product.unitPriceMinor }] } });
  const key = randomUUID();
  const created = await send(body, key);
  expect(created.status()).toBe(201);
  const order: OrderResponse = await created.json();
  expect(order.order).toMatchObject({ status: "SIMULATED_CONFIRMED", currency: "USD", totalMinor: product.unitPriceMinor, shippingMinor: 0, taxMinor: 0 });
  expect(order.order).not.toHaveProperty("customerEmail");
  expect(order.order).not.toHaveProperty("guestTokenHash");
  const replay = await send(body, key);
  expect(replay.status()).toBe(200);
  expect(replay.headers()["idempotency-replayed"]).toBe("true");
  expect(await replay.json()).toEqual(order);
  const conflict = await send({ ...body, customer: { ...body.customer, name: "Changed Customer" } }, key);
  expect(conflict.status()).toBe(409);
  expect((await conflict.json()).error.code).toBe("IDEMPOTENCY_CONFLICT");
  expect(await (await request.get(`/api/orders/${order.order.id}`)).json()).toEqual(order);
  const after = await (await request.get(`/api/products/${product.slug}`)).json();
  expect(after.product.stockQuantity).toBe(product.stockQuantity - 1);
  const stranger = await playwright.request.newContext({ baseURL: origin });
  try {
    expect((await stranger.get(`/api/orders/${order.order.id}`)).status()).toBe(404);
    expect((await stranger.get(`/orders/${order.order.id}`)).status()).toBe(404);
  } finally { await stranger.dispose(); }
});

test("customer pages integrate search, persistent cart, checkout and confirmation", async ({ page, context }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/");
  await page.getByLabel("Find your everyday essential").fill("mug");
  await page.getByLabel("Category", { exact: true }).selectOption("home-living");
  await page.getByLabel("In stock only").check();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await expect(page).toHaveURL(/q=mug/);
  await expect(page.locator("#catalog .product-card")).toHaveCount(1);
  await page.getByRole("link", { name: "View Stoneware Mug", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Stoneware Mug");
  await page.getByRole("button", { name: "Add to cart", exact: true }).click();
  await page.getByRole("link", { name: "View cart", exact: true }).click();
  const quantity = page.getByLabel("Quantity for Stoneware Mug", { exact: true });
  await quantity.fill("2");
  await expect(quantity).toHaveValue("2");
  await page.reload();
  await expect(page.getByLabel("Quantity for Stoneware Mug", { exact: true })).toHaveValue("2");
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("A thoughtful checkout.");
  await page.getByLabel("Full name", { exact: true }).fill("Demo Shopper");
  await page.getByLabel("Email address", { exact: true }).fill("shopper@example.test");
  await page.getByLabel("Street address", { exact: true }).fill("123 Demo Lane");
  await page.getByLabel("City", { exact: true }).fill("New York");
  await page.getByLabel("ZIP code", { exact: true }).fill("10001");
  await page.getByRole("button", { name: "Place simulated order" }).click();
  await expect(page).toHaveURL(/\/orders\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "Good things, confirmed." })).toBeVisible();
  await expect(page.getByText("Stoneware Mug", { exact: true })).toBeVisible();
  const confirmationUrl = page.url();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Good things, confirmed." })).toBeVisible();
  await page.goto("/cart");
  await expect(page.getByText("Your cart is empty.", { exact: false })).toBeVisible();
  await context.clearCookies();
  const denied = await page.goto(confirmationUrl);
  expect(denied?.status()).toBe(404);
  expect(errors).toEqual([]);
});

test("empty, invalid, unavailable and mobile customer routes render usable states", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/cart");
  await expect(page.getByRole("heading", { level: 1, name: "Your cart" })).toBeVisible();
  await page.goto("/checkout");
  await expect(page.getByText("Your cart is ready for a new beginning.")).toBeVisible();
  await page.goto("/?q=no-matching-demo-product");
  await expect(page.getByText("No products matched these filters.", { exact: false })).toBeVisible();
  await page.goto("/?page=invalid");
  await expect(page.getByRole("link", { name: "Reset search" })).toBeVisible();
  const notFound = await page.goto("/products/no-such-product");
  expect(notFound?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "We couldn’t find that." })).toBeVisible();
  const missingOrder = await page.goto("/orders/00000000-0000-4000-8000-000000000000");
  expect(missingOrder?.status()).toBe(404);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
