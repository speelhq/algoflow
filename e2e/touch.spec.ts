// The editor by touch on an iPad mini in landscape (`pages.md`, Touch): Chromium's touch
// emulation, driven through the DevTools protocol, because Playwright's touchscreen only taps.
import type { CDPSession, Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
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

test("a connector takes a tap 44 px across", async ({ page }) => {
  const connector = page.locator('[data-testid="connector"][data-place="main/main/0"]');
  const at = await centerOf(page, connector);
  // 20 px from the center of the 24 px `+` is outside it and inside 44 px.
  await page.touchscreen.tap(at.x + 20, at.y);
  await expect(page.getByTestId("block-menu")).toBeVisible();
});

test("a touch beside the panel's handle drags it, and a mouse drags the line alone", async ({
  page,
}) => {
  const cdp = await page.context().newCDPSession(page);
  const panel = page.getByTestId("panel");
  const line = page.getByRole("separator");
  const readWidth = () => panel.evaluate((element) => element.getBoundingClientRect().width);
  // 21 px from the line's middle on the panel's side, and on the canvas's.
  for (const dx of [-21, 21]) {
    const middle = await centerOf(page, line);
    const width = await readWidth();
    const from = { x: middle.x + dx, y: middle.y };
    await touch(cdp, "touchStart", [from]);
    // Upward as well, which would scroll the canvas if the browser took the touch.
    await moveFinger(cdp, from, { x: from.x + 40, y: from.y - 80 }, 8);
    await touch(cdp, "touchEnd", []);
    expect(await readWidth()).toBe(width + 40);
  }
  for (const [dx, change] of [
    [-10, 0],
    [10, 0],
    [0, 40],
  ] as const) {
    const middle = await centerOf(page, line);
    const width = await readWidth();
    await page.mouse.move(middle.x + dx, middle.y);
    await page.mouse.down();
    await page.mouse.move(middle.x + dx + 40, middle.y, { steps: 4 });
    await page.mouse.up();
    expect(await readWidth()).toBe(width + change);
  }
});

test("a touch on a control beside the panel's handle goes to the control", async ({ page }) => {
  const cdp = await page.context().newCDPSession(page);
  const line = page.getByRole("separator");
  const middle = await centerOf(page, line);
  /**
   * Swipes toward the left, which moves no handle, and then taps, `dx` px from the line's middle at
   * the height of `control`, where both land on it.
   */
  const swipeAndTap = async (control: Locator, dx: number) => {
    const at = { x: middle.x + dx, y: (await centerOf(page, control)).y };
    await touch(cdp, "touchStart", [at]);
    await moveFinger(cdp, at, { x: at.x - 30, y: at.y }, 4);
    // The finger rests before it lifts, so no scroll glides on, which a tap would only stop.
    await page.waitForTimeout(100);
    await touch(cdp, "touchEnd", []);
    expect((await centerOf(page, line)).x).toBe(middle.x);
    await page.touchscreen.tap(at.x, at.y);
  };

  // Zoomed in, the chart is wider than the canvas, which then scrolls a chart node to the line.
  const node = page.locator('[data-block="fzb-prfb-001"][data-part="stmt"]');
  await page.getByRole("button", { name: "Zoom in" }).tap();
  await node.evaluate((element, x) => {
    element.scrollIntoView({ block: "center", behavior: "instant" });
    const scroller = element.closest('[data-testid="chart-scroll"]');
    scroller?.scrollBy({ left: element.getBoundingClientRect().left - x, behavior: "instant" });
  }, middle.x);
  await swipeAndTap(node, 20);
  const editor = page.getByTestId("block-editor");
  await expect(editor).toBeVisible();
  // Above the chart node, a tap lands on the empty canvas and closes the editor, as anywhere on it.
  await page.touchscreen.tap(middle.x + 20, (await centerOf(page, node)).y - 45);
  await expect(editor).toHaveCount(0);

  await swipeAndTap(page.getByRole("button", { name: "Show next hint" }), -20);
  await expect(page.getByTestId("panel")).toContainText("1 of 3 shown");
  await page.getByTestId("tab-python").tap();
  const code = page.getByTestId("python-line").nth(3);
  await swipeAndTap(code, -20);
  await expect(code).toHaveAttribute("data-selected");
  await page.getByTestId("tab-result").tap();
  await swipeAndTap(page.getByRole("button", { name: "Submit" }), -20);
  await expect(page.getByTestId("case-chips")).toBeVisible();

  await swipeAndTap(page.getByRole("button", { name: "Collapse the panel" }), -20);
  await expect(page.getByRole("separator")).toHaveCount(0);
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
