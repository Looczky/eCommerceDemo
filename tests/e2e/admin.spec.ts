import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import type { ProductsResponse } from "../../src/contracts/catalog";
import type { CheckoutRequest } from "../../src/contracts/checkout";

const origin = "http://127.0.0.1:3100";
const username = process.env.E2E_ADMIN_USERNAME;
const password = process.env.E2E_ADMIN_PASSWORD;

test("admin login, authorization, privacy, order completion and logout work end to end", async ({ page, request }) => {
  expect(username, "run this suite with the isolated admin validation runner").toBeTruthy();
  expect(password, "run this suite with the isolated admin validation runner").toBeTruthy();

  // Create a customer order through the public journey so admin reads real persisted snapshots.
  const products: ProductsResponse = await (await request.get("/api/products?inStock=true&pageSize=24")).json();
  const product = products.items.find((item) => item.stockQuantity > 10);
  expect(product, "fresh seeded database should include an in-stock product").toBeTruthy();
  await expect((await request.post("/api/session", { headers: { Origin: origin }, data: {} })).status()).toBe(204);
  const body: CheckoutRequest = {
    items: [{ productId: product!.id, quantity: 1, expectedUnitPriceMinor: product!.unitPriceMinor }],
    customer: { name: "Admin QA Buyer", email: "admin-qa@example.test" },
    shippingAddress: { line1: "55 QA Way", city: "New York", postalCode: "10001", countryCode: "US" },
  };
  const checkout = await request.post("/api/orders", {
    headers: { Origin: origin, "Idempotency-Key": randomUUID() }, data: body,
  });
  expect(checkout.status()).toBe(201);
  const created = (await checkout.json()).order;
  const stockAfterCheckout: ProductsResponse = await (await request.get("/api/products?inStock=true&pageSize=24")).json();
  const observedStock = stockAfterCheckout.items.find((item) => item.id === product!.id)?.stockQuantity;

  // No customer cookie or invalid query/body may bypass admin authorization.
  await expect((await request.get("/api/admin/session")).status()).toBe(401);
  await expect((await request.get("/api/admin/orders?unknown=x")).status()).toBe(401);
  await expect((await request.get(`/api/admin/orders/${created.id}`)).status()).toBe(401);
  await expect((await request.patch(`/api/admin/orders/${created.id}/completion`, { data: { completionStatus: "COMPLETED" } })).status()).toBe(401);
  await expect((await request.post("/api/admin/logout", { data: {} })).status()).toBe(401);
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin$/);

  // Both credential failure classes have the same public response.
  const invalidUsername = await request.post("/api/admin/login", {
    headers: { Origin: origin }, data: { username: "someone-else", password },
  });
  const invalidPassword = await request.post("/api/admin/login", {
    headers: { Origin: origin }, data: { username, password: `${password}x` },
  });
  expect(invalidUsername.status()).toBe(401);
  expect(invalidPassword.status()).toBe(401);
  const firstFailure = await invalidUsername.json();
  const secondFailure = await invalidPassword.json();
  expect(firstFailure.error.message).toBe(secondFailure.error.message);
  expect(firstFailure.error.message).not.toContain(username);
  expect(JSON.stringify(firstFailure)).not.toContain("someone-else");
  expect(JSON.stringify(firstFailure)).not.toContain(password);

  await page.goto("/admin");
  await page.getByLabel("Username").fill("someone-else");
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  const firstAlert = await page.getByRole("alert").innerText();
  await page.getByLabel("Username").fill(username!);
  await page.getByLabel("Password").fill(`${password}x`);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText(firstAlert);

  await page.getByLabel("Username").fill(username!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin\/orders$/);
  await expect(page.getByRole("heading", { level: 1, name: "Orders" })).toBeVisible();
  const cookies = await page.context().cookies(origin);
  const adminCookie = cookies.find((cookie) => cookie.name === "demo_admin");
  expect(adminCookie).toMatchObject({ httpOnly: true, sameSite: "Strict", path: "/" });
  expect(adminCookie!.expires - Date.now() / 1000).toBeGreaterThan(7 * 60 * 60);
  expect(await page.evaluate(() => document.cookie)).not.toContain("demo_admin");

  const sessionResponse = await page.context().request.get(`${origin}/api/admin/session`);
  expect(sessionResponse.status()).toBe(200);
  expect(sessionResponse.headers()["cache-control"]).toContain("private, no-store");
  expect(JSON.stringify(await sessionResponse.json())).not.toContain("demo_admin");

  await expect(page.getByRole("link", { name: `View order ${created.id}` })).toBeVisible();
  await page.getByRole("link", { name: `View order ${created.id}` }).click();
  await expect(page.getByText("admin-qa@example.test", { exact: true })).toBeVisible();
  await expect(page.getByText(product!.name, { exact: true })).toBeVisible();
  await expect(page.getByText("Frozen QA Snapshot", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();

  const wrongOrigin = await page.context().request.patch(`${origin}/api/admin/orders/${created.id}/completion`, {
    headers: { Origin: "https://attacker.example" }, data: { completionStatus: "COMPLETED" },
  });
  expect(wrongOrigin.status()).toBe(403);
  const unknownBody = await page.context().request.patch(`${origin}/api/admin/orders/${created.id}/completion`, {
    headers: { Origin: origin }, data: { completionStatus: "COMPLETED", totalMinor: 1 },
  });
  expect(unknownBody.status()).toBe(400);
  const oversized = await page.context().request.patch(`${origin}/api/admin/orders/${created.id}/completion`, {
    headers: { Origin: origin }, data: { completionStatus: "COMPLETED", padding: "x".repeat(17_000) },
  });
  expect(oversized.status()).toBe(413);
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Mark completed" }).click();
  await expect(page.getByRole("status")).toHaveText("Order marked Completed.");
  await expect(page.getByText(/Marked completed/)).toBeVisible();
  await page.getByRole("button", { name: "Mark pending" }).click();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting an administrator’s completion mark.")).toBeVisible();

  const persisted = await page.context().request.get(`${origin}/api/admin/orders/${created.id}`);
  expect(persisted.status()).toBe(200);
  expect((await persisted.json()).order).toMatchObject({ completionStatus: "PENDING", completedAt: null, totalMinor: product!.unitPriceMinor });
  await page.reload();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting an administrator’s completion mark.")).toBeVisible();
  const finalProducts: ProductsResponse = await (await request.get("/api/products?inStock=true&pageSize=24")).json();
  expect(finalProducts.items.find((item) => item.id === product!.id)?.stockQuantity).toBe(observedStock);

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto(`/admin/orders/${created.id}`);
  await expect(page).toHaveURL(/\/admin$/);
  await expect((await page.context().request.get(`${origin}/api/admin/session`)).status()).toBe(401);
});

test("admin login endpoint enforces origin, shape, content type and generic input errors", async ({ request }) => {
  const wrongOrigin = await request.post("/api/admin/login", {
    headers: { Origin: "https://attacker.example" }, data: { username, password },
  });
  expect(wrongOrigin.status()).toBe(403);
  const extraField = await request.post("/api/admin/login", {
    headers: { Origin: origin }, data: { username, password, role: "admin" },
  });
  expect(extraField.status()).toBe(400);
  const badType = await request.post("/api/admin/login", {
    headers: { Origin: origin, "Content-Type": "text/plain" }, data: "{}",
  });
  expect(badType.status()).toBe(415);
  const noQuery = await request.post("/api/admin/login?debug=true", {
    headers: { Origin: origin }, data: { username, password },
  });
  expect(noQuery.status()).toBe(400);
});
