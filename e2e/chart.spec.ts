// The chart, its Input chart nodes, zoom, path bar, and the solution.
import type { Locator } from "@playwright/test";
import { chartSettled, expect, test } from "./fixtures";
import { createNum, createStoredProgram, seedProgram, seedProgress, readSolution } from "./seed";

test.beforeEach(async ({ page }) => {
  await seedProgress(page, {});
});

test("an empty main draws Start, the Input chart node, and End under a path bar of main", async ({
  page,
}) => {
  await page.goto("/#/p/hello");
  const chart = page.getByTestId("chart");
  await expect(chart.locator("[data-chart-node]")).toHaveCount(3);
  await expect(chart).toContainText("Start");
  await expect(chart).toContainText('Input name ← "World"');
  await expect(chart).toContainText("End");
  await expect(page.getByTestId("path-segment")).toHaveText("main");
});

test("FizzBuzz draws its loop's check and take, diamonds with their conditions, and Yes/No edges", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  const chart = page.getByTestId("chart");
  // Each text whole, so a diamond's condition stands without `?`.
  for (const text of [/^next in range\(1, n \+ 1\)$/, /^i ← next$/, /^i % 15 == 0$/]) {
    await expect(chart.locator("text", { hasText: text }).first()).toBeVisible();
  }
  await expect(chart.locator("text", { hasText: /^Yes$/ })).toHaveCount(4);
  await expect(chart.locator("text", { hasText: /^No$/ })).toHaveCount(4);
});

test("no connector covers a Yes or a No (chart.md, Shapes, Edges)", async ({ page }) => {
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("connector").first().waitFor();
  const overlaps = await page.evaluate(() => {
    const rings = [...document.querySelectorAll('[data-testid="connector"]')].map((ring) =>
      ring.getBoundingClientRect(),
    );
    const labels = [...document.querySelectorAll('[data-testid="chart"] > text')].filter((text) =>
      /^(Yes|No)$/.test(text.textContent ?? ""),
    );
    return {
      labels: labels.length,
      covered: labels.flatMap((label) => {
        const box = label.getBoundingClientRect();
        const ring = rings.find(
          (r) =>
            r.right > box.left && r.left < box.right && r.bottom > box.top && r.top < box.bottom,
        );
        return ring ? [label.textContent] : [];
      }),
    };
  });
  expect(overlaps).toEqual({ labels: 8, covered: [] });
});

test("clicking a chart node selects its statement and highlights its Python lines", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  await page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]').click();
  await expect(page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]')).toHaveAttribute(
    "data-selected",
    "true",
  );
  await page.getByTestId("tab-python").click();
  await expect(page.locator('[data-testid="python-line"][data-selected]')).toHaveText(
    /print\("Fizz"\)/,
  );
});

test("an Input chart node lists the cases and choosing one sets it", async ({ page }) => {
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("input-chart-node").click();
  await page.getByRole("menuitem", { name: "n ← 3" }).click();
  await expect(page.getByTestId("chart")).toContainText("Input n ← 3");
});

test("zoom steps and returns to 100 %", async ({ page }) => {
  await page.goto("/#/p/fizzbuzz");
  const zoom = page.getByTestId("zoom");
  await expect(zoom).toContainText("100%");
  await page.getByRole("button", { name: "Zoom in" }).click();
  await expect(zoom).toContainText("125%");
  await page.getByRole("button", { name: "Zoom out" }).click();
  await page.getByRole("button", { name: "Zoom out" }).click();
  await expect(zoom).toContainText("80%");
  await page.getByRole("button", { name: "Zoom to 100 %" }).click();
  await expect(zoom).toContainText("100%");
});

test("Ctrl with the wheel zooms the chart about the pointer and leaves the page's scale", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  await chartSettled(page);
  const zoom = page.getByTestId("zoom");
  const node = page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]');
  const center = async () => {
    const box = await node.boundingBox();
    if (!box) throw new Error("not drawn");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const pixelRatio = await page.evaluate(() => window.devicePixelRatio);
  const before = await center();
  await page.mouse.move(before.x, before.y);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -200);
  await expect(zoom).toContainText("156%");
  await page.keyboard.up("Control");
  const after = await center();
  expect(Math.abs(after.x - before.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(after.y - before.y)).toBeLessThanOrEqual(1);
  expect(await page.evaluate(() => window.devicePixelRatio)).toBe(pixelRatio);
  // The run bar floats over the chart, so a wheel over it zooms the chart too.
  await page.getByTestId("run-bar").hover();
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(zoom).toContainText("195%");
  expect(await page.evaluate(() => window.devicePixelRatio)).toBe(pixelRatio);
});

test.describe("with the panel at half of a window 1280 px wide", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("FizzBuzz opens at 100 % and scrolls sideways", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "algoflow:layout",
        JSON.stringify({ panel: 640, collapsed: false, speed: 4 }),
      );
    });
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    await expect(page.getByTestId("zoom")).toContainText("100%");
    const scroll = page.getByTestId("chart-scroll");
    const { scrollWidth, clientWidth } = await scroll.evaluate((element) => ({
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    expect(scrollWidth).toBeGreaterThan(clientWidth);
  });

  test("+ keeps the chart node at the canvas's center in place", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "algoflow:layout",
        JSON.stringify({ panel: 640, collapsed: false, speed: 4 }),
      );
    });
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    await chartSettled(page);
    const scroll = page.getByTestId("chart-scroll");
    const node = page.locator('[data-block="fzb-if03-001"][data-part="cond"]');
    // The chart node's center, from the center of the canvas.
    const fromCenter = async () => {
      const view = await scroll.evaluate((element) => {
        const box = element.getBoundingClientRect();
        return {
          x: box.left + element.clientWidth / 2,
          y: box.top + element.clientHeight / 2,
        };
      });
      const box = await node.boundingBox();
      if (!box) throw new Error("not drawn");
      return { x: box.x + box.width / 2 - view.x, y: box.y + box.height / 2 - view.y };
    };
    // Scroll FizzBuzz along both axes so that `i % 3 == 0` stands at the canvas's center.
    const start = await fromCenter();
    await scroll.evaluate((element, by) => element.scrollBy({ left: by.x, top: by.y }), start);
    const before = await fromCenter();
    expect(Math.abs(before.x)).toBeLessThanOrEqual(1);
    expect(Math.abs(before.y)).toBeLessThanOrEqual(1);
    await page.getByRole("button", { name: "Zoom in" }).click();
    await page.getByRole("button", { name: "Zoom in" }).click();
    await expect(page.getByTestId("zoom")).toContainText("156%");
    // Each click rounds the scroll offsets to whole px, so the chart node stands within 1.5 px of
    // where two steps of 1.25 put its remaining distance from the center.
    const after = await fromCenter();
    expect(Math.abs(after.x - before.x * 1.25 ** 2)).toBeLessThanOrEqual(1.5);
    expect(Math.abs(after.y - before.y * 1.25 ** 2)).toBeLessThanOrEqual(1.5);
  });

  test("a drag on the empty canvas scrolls it, and a drag on a chart node lifts its block", async ({
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "algoflow:layout",
        JSON.stringify({ panel: 640, collapsed: false, speed: 4 }),
      );
    });
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    await chartSettled(page);
    const scroll = page.getByTestId("chart-scroll");
    const offsets = () =>
      scroll.evaluate((element) => ({ left: element.scrollLeft, top: element.scrollTop }));
    const box = await scroll.boundingBox();
    if (!box) throw new Error("not drawn");
    // The chart's left margin, 8 px from the canvas's edge, is outside every chart node.
    const from = { x: box.x + 8, y: box.y + box.height / 2 };
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x - 120, from.y - 150, { steps: 6 });
    await page.mouse.up();
    expect(await offsets()).toEqual({ left: 120, top: 150 });

    const node = page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]');
    const at = await node.boundingBox();
    if (!at) throw new Error("not drawn");
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await page.mouse.down();
    await page.mouse.move(at.x + at.width / 2 + 40, at.y + at.height / 2 + 40, { steps: 6 });
    await expect(page.getByTestId("drag-ghost")).toBeVisible();
    expect(await offsets()).toEqual({ left: 120, top: 150 });
    await page.mouse.up();
  });

  test("Shift with the wheel scrolls FizzBuzz sideways and leaves its scale", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "algoflow:layout",
        JSON.stringify({ panel: 640, collapsed: false, speed: 4 }),
      );
    });
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    const scroll = page.getByTestId("chart-scroll");
    await scroll.hover();
    await page.keyboard.down("Shift");
    await page.mouse.wheel(0, 100);
    await page.keyboard.up("Shift");
    await expect.poll(() => scroll.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
    await expect(page.getByTestId("zoom")).toContainText("100%");
  });
});

/** The room the canvas keeps below a chart node it scrolls into sight, at 100 %: a box and an edge. */
const ROOM = 40 + 48;
/** How far a gap may stand from `ROOM`: a selected or current outline reaches 1.25 px past its box. */
const OUTLINE = 2;

/**
 * How far `shape` stands inside the part of the canvas in sight: below the run bar, and above the
 * canvas's bottom edge.
 */
async function toSightGaps(shape: Locator): Promise<{ above: number; below: number }> {
  const page = shape.page();
  const sight = await page.locator("[data-chart-sight]").boundingBox();
  if (!sight) throw new Error("not drawn");
  const bottom = await page
    .getByTestId("chart-scroll")
    .evaluate((element) => element.getBoundingClientRect().top + element.clientHeight);
  const view = { top: sight.y, bottom };
  const box = await shape.boundingBox();
  if (!box) throw new Error("not drawn");
  return { above: box.y - view.top, below: view.bottom - (box.y + box.height) };
}

test.describe("scrolling into sight (chart.md, Zoom and highlight)", () => {
  const id = (tag: string, i: number) => `${tag}-${String(i).padStart(8, "0")}`;
  // Thirty prints, then `print(total)`, whose `total` has no value.
  const main = [
    ...Array.from({ length: 30 }, (_, i) => ({
      id: id("prt", i),
      type: "print",
      args: [createNum(id("num", i), i)],
    })),
    { id: id("bad", 0), type: "print", args: [{ id: id("var", 0), type: "var", name: "total" }] },
  ];
  const shape = (locator: Locator, block: string) =>
    locator.page().locator(`[data-block="${block}"] [data-shape]`);

  test("Run and a line of the Python tab scroll the block they select into sight, with room", async ({
    page,
  }) => {
    await seedProgram(page, "hello", createStoredProgram(main));
    await page.goto("/#/p/hello");
    const scroll = page.getByTestId("chart-scroll");
    const bad = shape(scroll, id("bad", 0));
    const run = page.getByRole("button", { name: /^Run/ });
    await run.click();
    await expect(page.getByTestId("block-editor")).toHaveAttribute("data-block", id("bad", 0));
    let gaps = await toSightGaps(bad);
    expect(gaps.above).toBeGreaterThan(0);
    expect(Math.abs(gaps.below - ROOM)).toBeLessThanOrEqual(OUTLINE);

    // Run leads to the block already selected, and scrolls it into sight again.
    await scroll.evaluate((element) => element.scrollTo({ top: 0 }));
    await run.click();
    gaps = await toSightGaps(bad);
    expect(gaps.above).toBeGreaterThan(0);
    expect(Math.abs(gaps.below - ROOM)).toBeLessThanOrEqual(OUTLINE);

    await page.keyboard.press("Escape");
    await scroll.evaluate((element) => element.scrollTo({ top: 0 }));
    await page.getByTestId("tab-python").click();
    // Line 31 holds `print(29)`, and line 4 `print(2)`.
    const lines = page.getByTestId("python-line");
    await lines.nth(30).click();
    gaps = await toSightGaps(shape(scroll, id("prt", 29)));
    expect(gaps.above).toBeGreaterThan(0);
    expect(Math.abs(gaps.below - ROOM)).toBeLessThanOrEqual(OUTLINE);

    // From below, the room stands above the chart node.
    await scroll.evaluate((element) => element.scrollTo({ top: element.scrollHeight }));
    await lines.nth(3).click();
    gaps = await toSightGaps(shape(scroll, id("prt", 2)));
    expect(Math.abs(gaps.above - ROOM)).toBeLessThanOrEqual(OUTLINE);
    expect(gaps.below).toBeGreaterThan(0);
  });

  test("the open editor stays below the run bar's margin while the chart scrolls under it", async ({
    page,
  }) => {
    await seedProgram(page, "hello", createStoredProgram(main));
    await page.goto("/#/p/hello");
    const print = page.locator(`[data-chart-node][data-block="${id("prt", 2)}"]`);
    await print.click();
    const editor = page.getByTestId("block-editor");
    await expect(editor).toBeVisible();
    const sight = await page.locator("[data-chart-sight]").boundingBox();
    if (!sight) throw new Error("not drawn");
    await page.mouse.move(sight.x + 40, sight.y + sight.height / 2);
    await page.mouse.wheel(0, 600);
    await expect
      .poll(() => page.getByTestId("chart-scroll").evaluate((element) => element.scrollTop))
      .toBe(600);
    await expect(print).not.toBeInViewport();
    const box = await editor.boundingBox();
    if (!box) throw new Error("not drawn");
    expect(box.y).toBeGreaterThanOrEqual(sight.y);
    expect(box.y + box.height).toBeLessThanOrEqual(sight.y + sight.height);
  });

  test("Stop leaves the canvas where the run left it, and Back to my program shows the selection", async ({
    page,
  }) => {
    await seedProgram(page, "hello", createStoredProgram(main.slice(0, 30)));
    await page.goto("/#/p/hello");
    const scroll = page.getByTestId("chart-scroll");
    const first = page.locator(`[data-chart-node][data-block="${id("prt", 0)}"]`);
    await first.click();
    await expect(page.getByTestId("block-editor")).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("block-editor")).toHaveCount(0);

    await page.getByRole("button", { name: /^Run/ }).click();
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(page.locator("[data-current]")).toHaveText("print(29)");
    const ended = await scroll.evaluate((element) => element.scrollTop);
    expect(ended).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Stop" }).click();
    await expect(page.locator("[data-current]")).toHaveCount(0);
    expect(await scroll.evaluate((element) => element.scrollTop)).toBe(ended);
    await expect(first).toHaveAttribute("data-selected", "true");
    await expect(first).not.toBeInViewport();

    // Run selected the Result tab, and the Problem tab holds Show solution.
    await page.getByTestId("tab-problem").click();
    await page.getByRole("button", { name: "Show solution" }).click();
    await page.getByRole("button", { name: "Back to my program" }).click();
    await expect(first).toHaveAttribute("data-selected", "true");
    await expect(first).toBeInViewport();
  });

  test.describe("in a window 800 px high", () => {
    test.use({ viewport: { width: 1280, height: 800 } });

    test("a run keeps room below its current chart node, at every step", async ({ page }) => {
      await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
      await page.goto("/#/p/fizzbuzz");
      await page.getByRole("button", { name: /^Run/ }).click();
      await page.getByRole("button", { name: /Pause/ }).click();
      const scroll = page.getByTestId("chart-scroll");
      const current = page.locator("[data-current]");
      for (let step = 0; step < 12; step += 1) {
        await page.keyboard.press("ArrowRight");
        if ((await current.count()) > 0 && (await current.textContent()) === "print(i)") break;
      }
      await expect(current).toHaveText("print(i)");
      const gaps = await toSightGaps(current.locator("[data-shape]"));
      expect(gaps.above).toBeGreaterThan(0);
      expect(Math.abs(gaps.below - ROOM)).toBeLessThanOrEqual(OUTLINE);

      // A step scrolls its chart node into sight again after the learner scrolled away.
      await scroll.evaluate((element) => element.scrollTo({ top: 0 }));
      await page.keyboard.press("ArrowLeft");
      await expect(current).not.toHaveText("print(i)");
      const back = await toSightGaps(current.locator("[data-shape]"));
      expect(back.above).toBeGreaterThan(0);
      expect(back.below).toBeGreaterThanOrEqual(ROOM - OUTLINE);
    });
  });
});

test("Show solution draws the solution read-only; Back to my program returns", async ({ page }) => {
  await page.goto("/#/p/fizzbuzz");
  await expect(page.getByTestId("chart").locator("[data-chart-node]")).toHaveCount(3);
  await page.getByRole("button", { name: "Show solution" }).click();
  await expect(page.getByTestId("solution-band")).toContainText("Solution");
  await expect(page.getByTestId("connector")).toHaveCount(0);
  await expect(page.getByTestId("chart")).toContainText("i % 15 == 0");
  await expect(page.getByTestId("input-chart-node")).toHaveCount(0);
  await page.getByRole("button", { name: "Back to my program" }).click();
  await expect(page.getByTestId("solution-band")).toHaveCount(0);
  await expect(page.getByTestId("chart").locator("[data-chart-node]")).toHaveCount(3);
});

test("opening another problem while a solution is shown draws that problem's chart", async ({
  page,
}) => {
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Show solution" }).click();
  await expect(page.getByTestId("solution-band")).toBeVisible();
  await page.goto("/#/p/max-of-three");
  await expect(page.getByTestId("chart")).toContainText("Input a ← 3");
});

test("Load into my program replaces the program with the solution as one undoable edit", async ({
  page,
}) => {
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Show solution" }).click();
  await page.getByRole("button", { name: "Load into my program" }).click();
  await expect(page.getByTestId("solution-band")).toHaveCount(0);
  await expect(page.getByTestId("chart")).toContainText("i % 15 == 0");
  await expect(page.getByTestId("connector").first()).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("chart").locator("[data-chart-node]")).toHaveCount(3);
});
