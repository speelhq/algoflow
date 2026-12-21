// The chart, its Input chart nodes, zoom, path bar, and the solution.
import { expect, test } from "./fixtures";
import { seedProgram, seedProgress, readSolution } from "./seed";
import { settledBox } from "./settle";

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
  const zoom = page.getByTestId("zoom");
  const node = page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]');
  const center = async () => {
    const box = await node.boundingBox();
    if (!box) throw new Error("not drawn");
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  };
  const pixelRatio = await page.evaluate(() => window.devicePixelRatio);
  await settledBox(page, node);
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

test("a chart narrower than the canvas stands at its center from the first frame that draws it", async ({
  page,
}) => {
  // How far the chart's center is from the canvas's in the first frame that draws them, read by a
  // resize observer of the canvas made after the app's own: the browser calls it after the app's,
  // and before it paints that frame.
  await page.addInitScript(() => {
    const gaps: number[] = [];
    Object.assign(window, { firstFrameGaps: gaps });
    const mutations = new MutationObserver(() => {
      const scroll = document.querySelector('[data-testid="chart-scroll"]');
      if (!scroll) return;
      mutations.disconnect();
      const sizes = new ResizeObserver(() => {
        sizes.disconnect();
        const chart = document.querySelector('[data-testid="chart"]');
        if (!chart) return;
        const box = chart.getBoundingClientRect();
        const view = scroll.getBoundingClientRect();
        const center = view.left + scroll.clientLeft + scroll.clientWidth / 2;
        gaps.push(Math.abs(box.left + box.width / 2 - center));
      });
      sizes.observe(scroll);
    });
    mutations.observe(document, { childList: true, subtree: true });
  });
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  const settled = await settledBox(page, page.getByTestId("chart"));
  const canvasWidth = await page.getByTestId("chart-scroll").evaluate((e) => e.clientWidth);
  expect(settled.width).toBeLessThan(canvasWidth);
  const gaps = await page.evaluate(
    () => (window as unknown as { firstFrameGaps: number[] }).firstFrameGaps,
  );
  expect(gaps).toHaveLength(1);
  expect(gaps[0]).toBeLessThanOrEqual(1);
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
    await settledBox(page, node);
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
    await page.evaluate(() => document.fonts.ready.then(() => true));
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
