// The gate on the viewport width.
import { expect, test } from "./fixtures";

test.describe("shell", () => {
  test("a viewport under 1024 px shows app.tooNarrow and no shell", async ({ page }) => {
    await page.setViewportSize({ width: 1023, height: 768 });
    await page.goto("/");
    await expect(page.getByTestId("too-narrow")).toBeVisible();
    await expect(page.getByTestId("shell")).toHaveCount(0);
  });

  test("an iPad mini in landscape shows the shell", async ({ page }) => {
    await page.setViewportSize({ width: 1133, height: 650 });
    await page.goto("/");
    await expect(page.getByTestId("shell")).toBeVisible();
    await expect(page.getByTestId("too-narrow")).toHaveCount(0);
  });

  test("a desktop viewport shows the shell", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("shell")).toBeVisible();
    await expect(page.getByTestId("too-narrow")).toHaveCount(0);
  });
});
