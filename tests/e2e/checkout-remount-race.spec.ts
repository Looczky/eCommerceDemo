import { expect, test } from "@playwright/test";

test("a delayed checkout response cannot consume cart additions twice after navigating away and back", async ({ page, context }) => {
  let releaseFirstResponse!: () => void;
  const firstResponseGate = new Promise<void>((resolve) => { releaseFirstResponse = resolve; });
  let firstOrderRequest!: () => void;
  const firstOrderRequestSeen = new Promise<void>((resolve) => { firstOrderRequest = resolve; });
  let orderRequestCount = 0;

  await page.route("**/api/orders", async (route) => {
    const response = await route.fetch();
    orderRequestCount += 1;
    if (orderRequestCount === 1) {
      firstOrderRequest();
      await firstResponseGate;
    }
    await route.fulfill({ response });
  });

  let external: Awaited<ReturnType<typeof context.newPage>> | undefined;
  try {
    await page.goto("/");
    await page.getByLabel("Find your everyday essential").fill("mug");
    await page.getByLabel("Category", { exact: true }).selectOption("home-living");
    await page.getByLabel("In stock only").check();
    await page.getByRole("button", { name: "Apply", exact: true }).click();
    await page.getByRole("link", { name: "View Stoneware Mug", exact: true }).click();
    await page.getByRole("button", { name: "Add to cart", exact: true }).click();
    await page.getByRole("link", { name: "View cart", exact: true }).click();
    await page.getByRole("link", { name: "Continue to checkout" }).click();
    await page.getByLabel("Full name", { exact: true }).fill("Recovery QA");
    await page.getByLabel("Email address", { exact: true }).fill("recovery@example.test");
    await page.getByLabel("Street address", { exact: true }).fill("1 Recovery Way");
    await page.getByLabel("City", { exact: true }).fill("New York");
    await page.getByLabel("ZIP code", { exact: true }).fill("10001");
    await page.getByRole("button", { name: "Place simulated order" }).click();
    await firstOrderRequestSeen;

    // While the successful response is delayed, simulate a later addition in
    // another tab. The one pending checkout still owns just the original unit.
    await page.getByRole("link", { name: /Cart/ }).click();
    external = await context.newPage();
    await external.goto("/cart");
    const storageKey = "ecommerce-demo:cart:v1";
    const externalCart = await external.evaluate((key) => {
      const saved = localStorage.getItem(key);
      if (!saved) throw new Error("Expected the initial cart to be persisted.");
      const cart = JSON.parse(saved);
      cart.items[0].quantity = 5;
      localStorage.setItem(key, JSON.stringify(cart));
      return cart.items[0];
    }, storageKey);
    await expect(page.getByLabel(`Quantity for Stoneware Mug`, { exact: true })).toHaveValue("5");
    await page.getByRole("link", { name: "Return to checkout" }).click();

    // A remounted CheckoutView retries the saved key while the first response
    // remains held. The server should replay the original order exactly once.
    await expect.poll(() => orderRequestCount).toBe(2);
    await expect(page.getByRole("heading", { name: "Good things, confirmed." })).toBeVisible();
    expect(externalCart.quantity).toBe(5);
    releaseFirstResponse();

    // The original component's promise can still finish after unmount. Its
    // completion must not subtract the same purchase from the updated cart again.
    await expect.poll(async () => external!.evaluate((key) => {
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved).items[0]?.quantity ?? 0 : 0;
    }, storageKey), { timeout: 5_000 }).toBe(4);
  } finally {
    releaseFirstResponse();
    await external?.close();
  }
});
