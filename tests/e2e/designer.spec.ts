import { expect, test } from "@playwright/test";

test.describe("PrintForge Phase 3 Designer & Auth", () => {
  test("renders Konva designer canvas, edits text, and opens real-time proof preview", async ({
    page,
  }) => {
    await page.goto("/design/custom-vinyl-sticker");

    await expect(page.locator("canvas").first()).toBeVisible();
    await page.getByLabel("Text Content").fill("VOLT LABS 2026");

    await page.getByRole("button", { name: "Real-Time Proof Preview" }).click();
    await expect(
      page.getByRole("dialog", { name: "Real-Time Proof Preview" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Close" }).click();
  });

  test("renders login and signup pages cleanly", async ({ page }) => {
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome Back" }),
    ).toBeVisible();

    await page.goto("/signup");
    await expect(
      page.getByRole("heading", { name: "Create Account" }),
    ).toBeVisible();
  });
});
