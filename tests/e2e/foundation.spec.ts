import { expect, test } from "@playwright/test";

test("production app renders with Tailwind CSS and page metadata", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle("E-commerce demo");
  const heading = page.getByRole("heading", { level: 1, name: "E-commerce demo" });
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-size", "30px");
});
