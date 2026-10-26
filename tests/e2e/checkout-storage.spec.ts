import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const cartKey = "ecommerce-demo:cart:v1";
const attemptKey = "ecommerce-demo:checkout:v1";

async function prepare(page: Page) {
  await page.goto("/");
  const product = (await (await page.request.get("/api/products/stoneware-mug")).json()).product;
  const session = await page.request.post("/api/session", { headers: { Origin: "http://127.0.0.1:3100" }, data: {} });
  const attempt = {
    key: randomUUID(), sessionMarker: session.headers()["checkout-session"],
    body: {
      items: [{ productId: product.id, quantity: 1, expectedUnitPriceMinor: product.unitPriceMinor }],
      customer: { name: "Storage QA", email: "storage@example.test" },
      shippingAddress: { line1: "1 Example Lane", city: "New York", postalCode: "10001", countryCode: "US" },
    },
  };
  await page.evaluate(({ attempt, cartKey, attemptKey }) => {
    localStorage.setItem(cartKey, JSON.stringify({ version: 1, items: [{ productId: attempt.body.items[0].productId, quantity: 5 }] }));
    sessionStorage.setItem(attemptKey, JSON.stringify(attempt));
  }, { attempt, cartKey, attemptKey });
  return attempt;
}

test("failed attempt deletion stays locked and replay finalizes the shared cart only once", async ({ page }) => {
  await prepare(page);
  await page.addInitScript((key) => {
    const original = Storage.prototype.removeItem;
    Storage.prototype.removeItem = function (name) {
      if (this === sessionStorage && name === key && !sessionStorage.getItem("allow-checkout-cleanup")) throw new Error("Simulated storage denial");
      return original.call(this, name);
    };
  }, attemptKey);
  await page.goto("/checkout");
  await expect(page.locator("main").getByRole("alert")).toContainText("order is confirmed");
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).items[0].quantity, cartKey)).toBe(4);
  expect(await page.evaluate((key) => sessionStorage.getItem(key), attemptKey)).not.toBeNull();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Abandon saved checkout" }).click();
  await expect(page.getByRole("button", { name: "Retry saved checkout" })).toBeVisible();
  await page.reload();
  await expect(page.locator("main").getByRole("alert")).toContainText("order is confirmed");
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).items[0].quantity, cartKey)).toBe(4);
  await page.evaluate(() => sessionStorage.setItem("allow-checkout-cleanup", "yes"));
  await page.getByRole("button", { name: "Retry saved checkout" }).click();
  await expect(page.getByRole("heading", { name: "Good things, confirmed." })).toBeVisible();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).items[0].quantity, cartKey)).toBe(4);
  expect(await page.evaluate((key) => sessionStorage.getItem(key), attemptKey)).toBeNull();
});

test("cloned pending attempts in two tabs consume the shared cart once", async ({ page, context }) => {
  const attempt = await prepare(page);
  const clone = await context.newPage();
  try {
    await clone.goto("/cart");
    await clone.evaluate(({ key, attempt }) => sessionStorage.setItem(key, JSON.stringify(attempt)), { key: attemptKey, attempt });
    await Promise.all([page.goto("/checkout"), clone.goto("/checkout")]);
    for (const tab of [page, clone]) {
      await expect(tab.getByRole("heading", { name: "Good things, confirmed." })).toBeVisible();
    }
    expect(page.url()).toBe(clone.url());
    expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).items[0].quantity, cartKey)).toBe(4);
  } finally { await clone.close(); }
});

test("legacy saved attempts stay locked and never auto-post under an unverified identity", async ({ page }) => {
  await prepare(page);
  await page.evaluate((key) => {
    const saved = JSON.parse(sessionStorage.getItem(key)!);
    delete saved.sessionMarker;
    sessionStorage.setItem(key, JSON.stringify(saved));
  }, attemptKey);
  let writes = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/orders")) writes++; });
  await page.goto("/checkout");
  await expect(page.locator("main").getByRole("alert")).toContainText("older saved checkout");
  await expect(page.getByRole("button", { name: "Retry saved checkout" })).toBeDisabled();
  expect(writes).toBe(0);
  expect(await page.evaluate((key) => sessionStorage.getItem(key), attemptKey)).not.toBeNull();
});

test("fresh checkout rejects missing Web Locks before submitting an order", async ({ page }) => {
  await prepare(page);
  await page.evaluate((key) => sessionStorage.removeItem(key), attemptKey);
  await page.goto("/checkout");
  await page.getByLabel("Full name", { exact: true }).fill("Compatibility QA");
  await page.getByLabel("Email address", { exact: true }).fill("compatibility@example.test");
  await page.getByLabel("Street address", { exact: true }).fill("1 Example Lane");
  await page.getByLabel("City", { exact: true }).fill("New York");
  await page.getByLabel("ZIP code", { exact: true }).fill("10001");
  await page.evaluate(() => Object.defineProperty(navigator, "locks", { configurable: true, value: undefined }));
  let orders = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/orders")) orders++; });
  await page.getByRole("button", { name: "Place simulated order" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("No order was submitted");
  expect(orders).toBe(0);
});
