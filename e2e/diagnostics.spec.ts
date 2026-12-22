// A chart node with a diagnostic shows a red dot; hovering shows the message and its fix.
import type { Locator, Page } from "@playwright/test";
import { chartSettled, expect, test } from "./fixtures";
import {
  createDeclareFirstProgram,
  createStoredProgram,
  readSolution,
  seedProgram,
  seedProgress,
} from "./seed";

test.beforeEach(async ({ page }) => {
  await seedProgress(page, {});
});

test("hovering a flagged chart node shows its message, and the fix applies", async ({ page }) => {
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.goto("/#/p/fizzbuzz");
  await expect(page.getByTestId("red-dot")).toHaveCount(1);
  await page.locator('[data-block="dgn-prnt-001"][data-part="stmt"]').hover();
  const message = page.getByTestId("diagnostic-message");
  await expect(message).toContainText("Give total a value before the if or loop");
  await message.getByRole("button", { name: "Give total a value before it" }).click();
  await expect(page.getByTestId("red-dot")).toHaveCount(0);
  await expect(page.getByTestId("chart")).toContainText("total ← None");
});

/**
 * Checks that the message, and its fix's button where it has one, lie within the part of the canvas
 * in sight, below the run bar.
 */
async function expectInSight(page: Page) {
  const area = await page.locator("[data-chart-sight]").boundingBox();
  const message = page.getByTestId("diagnostic-message");
  const button = message.getByRole("button");
  const boxes = [await message.boundingBox()];
  if ((await button.count()) > 0) boxes.push(await button.boundingBox());
  for (const box of boxes) {
    if (!area || !box) throw new Error("not drawn");
    expect(box.x).toBeGreaterThanOrEqual(area.x);
    expect(box.y).toBeGreaterThanOrEqual(area.y);
    expect(box.x + box.width).toBeLessThanOrEqual(area.x + area.width);
    expect(box.y + box.height).toBeLessThanOrEqual(area.y + area.height);
  }
}

/** Checks that the fix's button of `alert`, a diagnostic's message, stands under its text. */
async function expectFixUnderText(alert: Locator) {
  const text = await alert.locator("span").first().boundingBox();
  const button = await alert.getByRole("button").boundingBox();
  if (!text || !button) throw new Error("not drawn");
  expect(button.y).toBeGreaterThanOrEqual(text.y + text.height);
}

test.describe("in a window 1280 × 800 px (chart.md, Editing on the chart, Diagnostics)", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("the message beside a chart node at the canvas's right edge goes on its left", async ({
    page,
  }) => {
    // FizzBuzz's solution with its rightmost `print(i)` printing `total`, which has no value.
    const solution = JSON.stringify(readSolution("fizzbuzz"));
    const program = solution.replace(
      /("type":"print","args":\[\{"id":"[^"]+","type":"var","name":)"i"/,
      '$1"total"',
    );
    await seedProgram(page, "fizzbuzz", JSON.parse(program));
    await page.goto("/#/p/fizzbuzz");
    await chartSettled(page);
    const node = page.locator("[data-chart-node]", { hasText: "print(total)" });
    await node.hover();
    const message = page.getByTestId("diagnostic-message");
    await expect(message).toBeVisible();
    await expectInSight(page);
    const [shape, box] = [await node.boundingBox(), await message.boundingBox()];
    expect(box && shape && box.x + box.width <= shape.x).toBe(true);
  });

  test("the message beside a chart node at the canvas's bottom edge stays within it, and keeps its width at every zoom (Zoom and highlight)", async ({
    page,
  }) => {
    await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
    await page.goto("/#/p/fizzbuzz");
    await chartSettled(page);
    const node = page.locator('[data-block="dgn-prnt-001"][data-part="stmt"]');
    await node.hover();
    const message = page.getByTestId("diagnostic-message");
    await expect(message).toBeVisible();
    await expectInSight(page);
    const width = (await message.boundingBox())?.width;

    await page.mouse.move(400, 400);
    await expect(message).toHaveCount(0);
    await page.getByRole("button", { name: "Zoom out" }).click();
    await page.getByRole("button", { name: "Zoom out" }).click();
    await node.hover();
    await expect(message).toBeVisible();
    expect((await message.boundingBox())?.width).toBe(width);
  });

  test("the message beside a chart node half under the run bar stays below the run bar", async ({
    page,
  }) => {
    // Each `print(x)` is flagged, because `x` has no value.
    const id = (tag: string, i: number) => `dgn-${tag}-${String(i).padStart(3, "0")}`;
    const main = Array.from({ length: 20 }, (_, i) => ({
      id: id("prnx", i),
      type: "print",
      args: [{ id: id("xvar", i), type: "var", name: "x" }],
    }));
    await seedProgram(page, "fizzbuzz", createStoredProgram(main));
    await page.goto("/#/p/fizzbuzz");
    await chartSettled(page);
    const node = page.locator(`[data-block="${id("prnx", 5)}"][data-part="stmt"]`);
    const sight = await page.locator("[data-chart-sight]").boundingBox();
    const start = await node.boundingBox();
    if (!sight || !start) throw new Error("not drawn");
    const scrollTop = Math.round(start.y + start.height / 2 - sight.y);
    const scroll = page.getByTestId("chart-scroll");
    await scroll.evaluate((element, top) => element.scrollTo({ top }), scrollTop);
    // The pointer goes to the chart node's lower half, which the run bar leaves free.
    await page.mouse.move(start.x + start.width / 2, sight.y + start.height / 4);
    await expect(page.getByTestId("diagnostic-message")).toBeVisible();
    const shape = await node.boundingBox();
    expect(shape && shape.y < sight.y && shape.y + shape.height > sight.y).toBe(true);
    await expectInSight(page);
  });
});

test.describe("with the panel at half of a window 1024 × 800 px (chart.md, Editing on the chart, Diagnostics)", () => {
  test.use({ viewport: { width: 1024, height: 800 } });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem(
        "algoflow:layout",
        JSON.stringify({ panel: 512, collapsed: false, speed: 4 }),
      );
    });
  });

  /** Hovers `node` and returns where its message stands: below it, above it, or beside it. */
  async function findMessagePlace(page: Page, node: Locator) {
    await node.hover();
    const message = page.getByTestId("diagnostic-message");
    await expect(message).toBeVisible();
    await expectInSight(page);
    const [shape, box] = [await node.boundingBox(), await message.boundingBox()];
    if (!shape || !box) throw new Error("not drawn");
    if (box.y >= shape.y + shape.height) return "below";
    if (box.y + box.height <= shape.y) return "above";
    return "beside";
  }

  test("the message beside a chart node near the canvas's top, with no room on either side, stands below it", async ({
    page,
  }) => {
    // `x` has no value, so `print(x)`, the first chart node after Start, is flagged.
    const out = {
      id: "dgn-prnx-001",
      type: "print",
      args: [{ id: "dgn-xvar-001", type: "var", name: "x" }],
    };
    await seedProgram(page, "fizzbuzz", createStoredProgram([out]));
    await page.goto("/#/p/fizzbuzz");
    await chartSettled(page);
    const node = page.locator('[data-block="dgn-prnx-001"][data-part="stmt"]');
    expect(await findMessagePlace(page, node)).toBe("below");
  });

  test("the message beside a chart node near the canvas's bottom, with no room on either side or below, stands above it", async ({
    page,
  }) => {
    await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
    await page.goto("/#/p/fizzbuzz");
    await chartSettled(page);
    const node = page.locator('[data-block="dgn-prnt-001"][data-part="stmt"]');
    expect(await findMessagePlace(page, node)).toBe("above");
  });
});

test("Ctrl with the wheel over a diagnostic's message zooms the chart (chart.md, Zoom and highlight)", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.goto("/#/p/fizzbuzz");
  await chartSettled(page);
  await page.locator('[data-block="dgn-prnt-001"][data-part="stmt"]').hover();
  const message = page.getByTestId("diagnostic-message");
  await message.hover();
  const pixelRatio = await page.evaluate(() => window.devicePixelRatio);
  await page.keyboard.down("Control");
  await page.mouse.wheel(0, -100);
  await page.keyboard.up("Control");
  await expect(page.getByTestId("zoom")).not.toContainText("100%");
  expect(await page.evaluate(() => window.devicePixelRatio)).toBe(pixelRatio);
});

test("a diagnostic's fix stands under its message, on the chart and in the block editor", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.goto("/#/p/fizzbuzz");
  await chartSettled(page);
  await page.locator('[data-block="dgn-prnt-001"][data-part="stmt"]').hover();
  await expectFixUnderText(page.getByTestId("diagnostic-message").getByRole("alert"));
  // Run opens the block's editor on the flagged block.
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expectFixUnderText(page.getByTestId("block-editor").getByRole("alert"));
});

test("an empty slot shows no dot, only its hint", async ({ page }) => {
  const assign = {
    id: "dgn-asg0-001",
    type: "assign",
    target: { id: "dgn-tgt-0002", type: "var", name: "x" },
    value: { id: "dgn-emp0-001", type: "draft", text: "" },
  };
  await seedProgram(page, "fizzbuzz", createStoredProgram([assign]));
  await page.goto("/#/p/fizzbuzz");
  await expect(page.getByTestId("chart")).toContainText("x ← value");
  await expect(page.getByTestId("red-dot")).toHaveCount(0);
});

test("a draft shows its text and no dot, until Run leads to it", async ({ page }) => {
  const assign = {
    id: "dgn-asg1-001",
    type: "assign",
    target: { id: "dgn-tgt-0003", type: "var", name: "x" },
    value: { id: "dgn-drf0-001", type: "draft", text: "1 +" },
  };
  await seedProgram(page, "fizzbuzz", createStoredProgram([assign]));
  await page.goto("/#/p/fizzbuzz");
  await expect(page.getByTestId("chart")).toContainText("x ← 1 +");
  await expect(page.getByTestId("red-dot")).toHaveCount(0);
  await page.getByTestId("tab-python").click();
  await expect(page.getByTestId("python-line").nth(1)).toHaveText("2x = 1 +");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator('[data-block="dgn-asg1-001"][data-part="stmt"]')).toHaveAttribute(
    "data-selected",
    "true",
  );
  // The message is on the explanation line, not at the editor's top, and the line underlines the
  // draft's text from where the parser stopped.
  const editor = page.getByTestId("block-editor");
  await expect(editor.getByTestId("explanation")).toContainText("Syntax error at character 3");
  await expect(editor.getByRole("alert")).toHaveCount(0);
  await expect(editor.locator("[data-value-line]").last()).toHaveValue("1 +");
});

test("once Run leads to a target's text that writes no target, its line underlines all of it", async ({
  page,
}) => {
  const assign = {
    id: "dgn-asg2-001",
    type: "assign",
    target: { id: "dgn-drf0-002", type: "draft", text: "a + 1" },
    value: { id: "dgn-num0-001", type: "num", value: 1, float: false, raw: "1" },
  };
  await seedProgram(page, "fizzbuzz", createStoredProgram([assign]));
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  const editor = page.getByTestId("block-editor");
  await expect(editor.getByTestId("explanation")).toContainText(
    "Only a variable or an item of a list",
  );
  // The variable keeps its own span, so the underline runs over two.
  await expect(editor.locator(".decoration-wavy")).toHaveText(["a", " + 1"]);
});
