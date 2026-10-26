import { expect, test } from "@playwright/test";

test("production app renders with Tailwind CSS and page metadata", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("Form & Field — Considered essentials");
  const heading = page.getByRole("heading", { level: 1, name: "Good things. Every day." });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-weight", "400");
  await expect(page.locator("#catalog .product-card")).toHaveCount(24);
  await expect(page.locator("body")).toHaveCSS("margin", "0px");
});
