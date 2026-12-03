// The editor by touch on an iPad mini in landscape (`pages.md`, Touch): Chromium's touch
// emulation, driven through the DevTools protocol, because Playwright's touchscreen only taps.
import type { CDPSession, Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { readSolution, seedProgram, seedProgress } from "./seed";

test.use({ viewport: { width: 1133, height: 650 }, hasTouch: true });

type Point = { x: number; y: number };

/** The fingers on the screen, sent as one touch event. */
async function touch(
  cdp: CDPSession,
  type: "touchStart" | "touchMove" | "touchEnd",
  points: Point[],
): Promise<void> {
  await cdp.send("Input.dispatchTouchEvent", {
    type,
    touchPoints: points.map((point, id) => ({ ...point, id })),
  });
}

/** A locator's center, once its box has settled after the fonts load. */
async function centerOf(page: Page, locator: Locator): Promise<Point> {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const box = await locator.boundingBox();
  if (!box) throw new Error("not drawn");
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** A finger held on `at` for longer than a long press, before it lifts. */
async function longPress(page: Page, cdp: CDPSession, at: Point): Promise<void> {
  await touch(cdp, "touchStart", [at]);
  await page.waitForTimeout(700);
  await touch(cdp, "touchEnd", []);
}

test.beforeEach(async ({ page }) => {
  await seedProgress(page, {});
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
});

test("a long press on a block menu's entry shows its help and inserts nothing", async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  const blocks = page.locator("[data-chart-node]");
  const count = await blocks.count();
  await page.locator('[data-testid="connector"][data-place="main/main/0"]').tap();
  const entry = page.getByTestId("block-menu").locator("[data-entry]").first();
  await longPress(page, cdp, await centerOf(page, entry));
  const tip = page.locator('[data-slot="tooltip-content"]');
  await expect(tip).toBeVisible();
  const [tipBox, menuBox] = [
    await tip.boundingBox(),
    await page.getByTestId("block-menu").boundingBox(),
  ];
  if (!tipBox || !menuBox) throw new Error("not drawn");
  expect(tipBox.x).toBeGreaterThan(menuBox.x + menuBox.width);
  await expect(page.getByTestId("block-menu")).toBeVisible();
  await expect(blocks).toHaveCount(count);
});

test("a long press on Duplicate shows its name and duplicates nothing", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const blocks = page.locator("[data-chart-node]");
  await page.locator('[data-block="fzb-prnt-001"][data-part="stmt"]').tap();
  const count = await blocks.count();
  const duplicate = page.getByRole("button", { name: "Duplicate" });
  await longPress(page, cdp, await centerOf(page, duplicate));
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText("Duplicate");
  await expect(blocks).toHaveCount(count);
  // A tap still presses it, and the tip goes once the finger lifts.
  await duplicate.tap();
  await expect(blocks).toHaveCount(count + 1);
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0, { timeout: 3000 });
});

test("a long press on Speed shows its name and opens no menu; on a disabled Step, nothing", async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  const tip = page.locator('[data-slot="tooltip-content"]');
  const bar = page.getByTestId("run-bar");
  await longPress(page, cdp, await centerOf(page, bar.getByRole("button", { name: "Step" })));
  await page.waitForTimeout(100);
  await expect(tip).toHaveCount(0);
  await longPress(page, cdp, await centerOf(page, page.getByTestId("speed")));
  await expect(tip).toHaveText("Speed");
  await expect(page.getByRole("menu")).toHaveCount(0);
});
