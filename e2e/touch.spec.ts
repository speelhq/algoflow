// The editor by touch on an iPad mini in landscape (`pages.md`, Touch): Chromium's touch
// emulation, driven through the DevTools protocol, because Playwright's touchscreen only taps.
import type { CDPSession, Locator, Page } from "@playwright/test";
import { chartSettled, expect, test } from "./fixtures";
import { createDeclareFirstProgram, readSolution, seedProgram, seedProgress } from "./seed";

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

/** A locator's center, once the chart has settled. */
async function centerOf(page: Page, locator: Locator): Promise<Point> {
  await chartSettled(page);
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

/** A finger moved from `from` to `to` in `steps`, without lifting. */
async function moveFinger(cdp: CDPSession, from: Point, to: Point, steps: number): Promise<void> {
  for (let step = 1; step <= steps; step++) {
    const x = from.x + ((to.x - from.x) * step) / steps;
    const y = from.y + ((to.y - from.y) * step) / steps;
    await touch(cdp, "touchMove", [{ x, y }]);
    // A frame between moves, as a finger's moves come.
    await new Promise((resolve) => setTimeout(resolve, 16));
  }
}

test.beforeEach(async ({ page }) => {
  await seedProgress(page, {});
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
});

test("a touch drag on a chart node scrolls the chart, and after a long press moves its block", async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  const scroll = page.getByTestId("chart-scroll");
  // `print("FizzBuzz")`, which the canvas shows at 1133 × 650 without a scroll.
  const block = page.locator('[data-block="fzb-prfb-001"][data-part="stmt"]');
  const from = await centerOf(page, block);
  await touch(cdp, "touchStart", [from]);
  await moveFinger(cdp, from, { x: from.x, y: from.y - 120 }, 8);
  await touch(cdp, "touchEnd", []);
  await expect(page.getByTestId("drag-ghost")).toHaveCount(0);
  await expect.poll(() => scroll.evaluate((element) => element.scrollTop)).toBeGreaterThan(0);

  await scroll.evaluate((element) => element.scrollTo({ top: 0, behavior: "instant" }));
  await page.getByTestId("tab-python").click();
  const held = await centerOf(page, block);
  const to = await centerOf(
    page,
    page.locator('[data-testid="connector"][data-place="main/main/0"]'),
  );
  await touch(cdp, "touchStart", [held]);
  await page.waitForTimeout(700);
  await moveFinger(cdp, held, to, 12);
  await expect(page.getByTestId("drag-ghost")).toBeVisible();
  await touch(cdp, "touchEnd", []);
  await expect(page.getByTestId("python-line").nth(1)).toHaveText('2print("FizzBuzz")');
});

test("a touch drag that scrolls the chart leaves the block editor open, and a tap outside closes it", async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  const scroll = page.getByTestId("chart-scroll");
  const editor = page.getByTestId("block-editor");
  await page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]').tap();
  await expect(editor).toBeVisible();
  const before = await scroll.evaluate((element) => element.scrollTop);
  // `print("FizzBuzz")`, beside the editor's left edge, where a finger scrolls the chart.
  const from = await centerOf(page, page.locator('[data-block="fzb-prfb-001"][data-part="stmt"]'));
  await touch(cdp, "touchStart", [from]);
  await moveFinger(cdp, from, { x: from.x, y: from.y - 120 }, 8);
  await touch(cdp, "touchEnd", []);
  await expect.poll(() => scroll.evaluate((element) => element.scrollTop)).toBeGreaterThan(before);
  await expect(editor).toBeVisible();

  // A tap while the chart still glides only stops it, so the tap waits for the chart to stand.
  const settled = () =>
    scroll.evaluate(
      (element) =>
        new Promise<boolean>((resolve) => {
          const top = element.scrollTop;
          setTimeout(() => resolve(element.scrollTop === top), 100);
        }),
    );
  await expect.poll(settled).toBe(true);
  const box = await scroll.boundingBox();
  if (!box) throw new Error("not drawn");
  // Clear of the panel's handle, which takes a touch 22 px into the canvas.
  await page.touchscreen.tap(box.x + 40, box.y + box.height / 2);
  await expect(editor).toHaveCount(0);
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
  // Beside the menu (`editor.md`, Block menu): on its left here, where the 32 rem menu leaves too
  // little room on its right.
  const beside = tipBox.x >= menuBox.x + menuBox.width || tipBox.x + tipBox.width <= menuBox.x;
  expect(beside).toBe(true);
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

test("a finger that moves 8 px still makes a long press, and one that moves 12 px does not", async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  const tip = page.locator('[data-slot="tooltip-content"]');
  await page.locator('[data-block="fzb-prnt-001"][data-part="stmt"]').tap();
  const at = await centerOf(page, page.getByRole("button", { name: "Duplicate" }));
  const holdAndMove = async (px: number) => {
    await touch(cdp, "touchStart", [at]);
    await moveFinger(cdp, at, { x: at.x, y: at.y + px }, 4);
    await page.waitForTimeout(700);
  };
  await holdAndMove(12);
  await expect(tip).toHaveCount(0);
  await touch(cdp, "touchEnd", []);
  await holdAndMove(8);
  await expect(tip).toHaveText("Duplicate");
  await touch(cdp, "touchEnd", []);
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

test("a pinch over the chart zooms it and not the page", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const center = await centerOf(page, page.getByTestId("chart-scroll"));
  const fingers = (gap: number): Point[] => [
    { x: center.x - gap, y: center.y },
    { x: center.x + gap, y: center.y },
  ];
  await touch(cdp, "touchStart", fingers(50));
  for (const gap of [60, 70, 80, 90, 100]) await touch(cdp, "touchMove", fingers(gap));
  await touch(cdp, "touchEnd", []);
  await expect(page.getByTestId("zoom")).toContainText("200%");
  expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
});

test("two fingers held on a chart node pinch the chart and drag no block", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const at = await centerOf(page, page.locator('[data-block="fzb-prfb-001"][data-part="stmt"]'));
  const fingers = (gap: number): Point[] => [at, { x: at.x + gap, y: at.y }];
  await touch(cdp, "touchStart", [at]);
  await touch(cdp, "touchStart", fingers(40));
  await page.waitForTimeout(700);
  for (const gap of [60, 80]) await touch(cdp, "touchMove", fingers(gap));
  await expect(page.getByTestId("drag-ghost")).toHaveCount(0);
  await touch(cdp, "touchEnd", []);
  await expect(page.getByTestId("zoom")).not.toContainText("100%");
});

test("a connector takes a tap 44 px across, and the panel's handle a touch 44 px across", async ({
  page,
}) => {
  const connector = page.locator('[data-testid="connector"][data-place="main/main/0"]');
  const at = await centerOf(page, connector);
  // The last whole pixel within 22 px of the center of the 24 px `+`: Chromium clicks where a tap
  // lands, rounded to a whole pixel.
  await page.touchscreen.tap(Math.ceil(at.x + 22) - 1, at.y);
  await expect(page.getByTestId("block-menu")).toBeVisible();
  await page.keyboard.press("Escape");

  const handle = page.getByRole("separator");
  const box = await handle.boundingBox();
  if (!box) throw new Error("not drawn");
  const hit = await page.evaluate(
    ({ x, y }) => document.elementFromPoint(x, y)?.closest('[role="separator"]') !== null,
    { x: box.x + box.width / 2 + 20, y: box.y + box.height / 2 },
  );
  expect(hit).toBe(true);
});

test("a tap on a flagged chart node shows its message and fix in the editor, with no hover card", async ({
  page,
}) => {
  // The seed written last wins, on a load after the one that `beforeEach` made.
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.reload();
  // On the box, outside its slot, so the editor opens with no field being typed in.
  await page
    .locator('[data-block="dgn-prnt-001"][data-part="stmt"]')
    .tap({ position: { x: 8, y: 20 } });
  const editor = page.getByTestId("block-editor");
  await expect(editor).toContainText("Give total a value before the if or loop");
  await expect(editor.getByRole("button", { name: "Give total a value before it" })).toBeVisible();
  await expect(page.getByTestId("diagnostic-message")).toHaveCount(0);
});
