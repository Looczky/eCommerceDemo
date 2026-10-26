import { expect, test } from "@playwright/test";

test("a saved uncertain checkout is not created again under a replacement guest cookie", async ({ page, context }) => {
  let requestCount = 0;
  let firstOrderId = "";
  let replacementOrderId = "";

  await page.goto("/");
  const productResponse = await page.request.get("/api/products?inStock=true&pageSize=48");
  const products = await productResponse.json();
  const product = products.items.find((entry: { slug: string; stockQuantity: number }) => entry.slug === "stoneware-mug" && entry.stockQuantity > 2);
  expect(product).toBeTruthy();
  const startingStock: number = product.stockQuantity;

  await page.getByLabel("Find your everyday essential").fill("mug");
  await page.getByLabel("Category", { exact: true }).selectOption("home-living");
  await page.getByLabel("In stock only").check();
  await page.getByRole("button", { name: "Apply", exact: true }).click();
  await page.getByRole("link", { name: "View Stoneware Mug", exact: true }).click();
  await page.getByRole("button", { name: "Add to cart", exact: true }).click();
  await page.getByRole("link", { name: "View cart", exact: true }).click();
  await page.getByRole("link", { name: "Continue to checkout" }).click();
  await page.getByLabel("Full name", { exact: true }).fill("Cookie Recovery QA");
  await page.getByLabel("Email address", { exact: true }).fill("cookie-recovery@example.test");
  await page.getByLabel("Street address", { exact: true }).fill("1 Recovery Way");
  await page.getByLabel("City", { exact: true }).fill("New York");
  await page.getByLabel("ZIP code", { exact: true }).fill("10001");

  await page.route("**/api/orders", async (route) => {
    requestCount += 1;
    if (requestCount === 1) {
      // Model the server committing while the client loses the successful response.
      const response = await route.fetch();
      firstOrderId = (await response.json()).order.id;
      await route.abort("failed");
      return;
    }
    const response = await route.fetch();
    replacementOrderId = (await response.json()).order?.id ?? "";
    await route.fulfill({ response });
  });

  await page.getByRole("button", { name: "Place simulated order" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("couldn't confirm whether your order completed");
  expect(firstOrderId).toMatch(/^[0-9a-f-]{36}$/);

  // A different tab establishes a fresh valid guest cookie while the original
  // tab still holds only the frozen key and payload in sessionStorage.
  await context.clearCookies();
  const otherTab = await context.newPage();
  try {
    await otherTab.goto("/");
    const bootstrap = await otherTab.evaluate(async () => (await fetch("/api/session", {
      method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: "{}",
    })).status);
    expect(bootstrap).toBe(204);
  } finally { await otherTab.close(); }

  // Recovery must reject the replacement identity instead of creating a second order.
  await page.reload();
  await expect(page.locator("main").getByRole("alert")).toContainText("missing or changed");
  expect(requestCount).toBe(2);
  expect(replacementOrderId).toBe("");
  const updated = await (await page.request.get("/api/products/stoneware-mug")).json();
  expect(updated.product.stockQuantity).toBe(startingStock - 1);
});
