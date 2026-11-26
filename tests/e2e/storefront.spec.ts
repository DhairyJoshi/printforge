import { expect, test } from "@playwright/test";

test.describe("PrintForge Phase 2 Public Storefront", () => {
  test("displays all 6 print division tiles and updates INR/GST pricing live", async ({
    page,
  }) => {
    await page.goto("/");

    const divisions = [
      "labels-stickers",
      "race-event-numbers",
      "mtb-boards",
      "stamps",
      "trophies",
      "laser-cut-work",
    ];
    for (const slug of divisions) {
      await expect(page.getByTestId(`division-tile-${slug}`)).toBeVisible();
    }

    const totalBefore = await page
      .getByTestId("quote-total-inc-tax")
      .textContent();

    await page.getByLabel("Quantity").fill("100");
    await expect(page.getByTestId("volume-discount-badge")).toContainText("18%");

    const totalAfter = await page
      .getByTestId("quote-total-inc-tax")
      .textContent();
    expect(totalAfter).not.toBe(totalBefore);
  });

  test("filters the real-work gallery by division", async ({ page }) => {
    await page.goto("/gallery");
    await expect(page.locator("[data-testid^='gallery-card-']")).toHaveCount(6);

    await page.getByRole("tab", { name: "MTB Boards" }).click();
    await expect(page.locator("[data-testid^='gallery-card-']")).toHaveCount(1);
    await expect(page.getByTestId("gallery-card-mtb-boards")).toBeVisible();
  });
});
