// Every button's press area (`pages.md`, Buttons): at least 44 by 44 px around each button that
// `Button` or `buttonVariants` draws, taking presses, and no two overlapping, measured in each state
// of the Problem and Playground pages that draws a row of buttons.
import type { Locator, Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  createDeclareFirstProgram,
  createFirstIsLargestProgram,
  createStoredProgram,
  readSolution,
  seedPlayground,
  seedProgram,
  seedProgress,
} from "./seed";

type Box = { left: number; top: number; right: number; bottom: number };

/**
 * A button's name, its drawn box, its press area, and what takes a press at each edge of the area
 * that the button doesn't.
 */
type PressArea = { name: string; drawn: Box; area: Box; missed: string[] };

/** Layout rounds a box's edges to 1/64 px, so areas that meet may share that much. */
const ROUNDING = 1 / 64;

/** The press area of each button on the page: the button and its `::after`, which draws nothing. */
async function findPressAreas(page: Page): Promise<PressArea[]> {
  // What the pointer opens, a tip or a flagged chart node's message, would cover the areas beside
  // it, so the pointer leaves first.
  await page.mouse.move(0, 0);
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0);
  await expect(page.getByTestId("diagnostic-message")).toHaveCount(0);
  // A popup that is still growing into place, such as the block editor, is drawn scaled.
  await page.waitForFunction(() => document.getAnimations().length === 0);
  return page.locator(".group\\/button").evaluateAll((buttons) =>
    buttons
      .filter((button) => button.getClientRects().length > 0)
      .map((button) => {
        const drawn = button.getBoundingClientRect();
        const style = getComputedStyle(button);
        const after = getComputedStyle(button, "::after");
        // `::after` stands in the padding box, inside the button's border.
        const left = drawn.left + parseFloat(style.borderLeftWidth) + parseFloat(after.left);
        const top = drawn.top + parseFloat(style.borderTopWidth) + parseFloat(after.top);
        const area = {
          left: Math.min(drawn.left, left),
          top: Math.min(drawn.top, top),
          right: Math.max(drawn.right, left + parseFloat(after.width)),
          bottom: Math.max(drawn.bottom, top + parseFloat(after.height)),
        };
        // A press on the last whole pixel inside each edge of the area, at the middle of the edge,
        // because `elementFromPoint()` rounds a point to whole pixels.
        const middle = {
          x: Math.round((area.left + area.right) / 2),
          y: Math.round((area.top + area.bottom) / 2),
        };
        const edges = [
          { x: middle.x, y: Math.ceil(area.top) },
          { x: Math.floor(area.right) - 1, y: middle.y },
          { x: middle.x, y: Math.floor(area.bottom) - 1 },
          { x: Math.ceil(area.left), y: middle.y },
        ];
        // A disabled button takes no presses (`disabled:pointer-events-none`).
        const disabled = button.matches(":disabled, [aria-disabled='true']");
        const missed = disabled
          ? []
          : edges
              .map(({ x, y }) => document.elementFromPoint(x, y))
              .filter((element) => !button.contains(element))
              .map((element) => element?.outerHTML.slice(0, 120) ?? "nothing");
        return {
          name: button.getAttribute("aria-label") ?? button.textContent ?? "",
          drawn: { left: drawn.left, top: drawn.top, right: drawn.right, bottom: drawn.bottom },
          area,
          missed,
        };
      }),
  );
}

/** Checks the press area of each button on the page. */
async function expectPressAreas(page: Page): Promise<void> {
  const areas = await findPressAreas(page);
  expect(areas.length).toBeGreaterThan(0);
  for (const { name, drawn, area, missed } of areas) {
    expect(area.right - area.left, name).toBeGreaterThanOrEqual(44 - ROUNDING);
    expect(area.bottom - area.top, name).toBeGreaterThanOrEqual(44 - ROUNDING);
    // Centered on the button.
    expect(Math.abs(area.left + area.right - drawn.left - drawn.right), name).toBeLessThan(1);
    expect(Math.abs(area.top + area.bottom - drawn.top - drawn.bottom), name).toBeLessThan(1);
    expect(missed, name).toEqual([]);
  }
  const overlaps: string[] = [];
  areas.forEach((one, index) => {
    for (const other of areas.slice(index + 1)) {
      const width =
        Math.min(one.area.right, other.area.right) - Math.max(one.area.left, other.area.left);
      const height =
        Math.min(one.area.bottom, other.area.bottom) - Math.max(one.area.top, other.area.top);
      if (width > ROUNDING && height > ROUNDING) overlaps.push(`${one.name} and ${other.name}`);
    }
  });
  expect(overlaps).toEqual([]);
  // An area that reaches past the window's edge doesn't make the window scroll.
  const window = await page.evaluate(() => ({
    width: document.documentElement.scrollWidth - innerWidth,
    height: document.documentElement.scrollHeight - innerHeight,
  }));
  expect(window).toEqual({ width: 0, height: 0 });
}

async function getBox(
  locator: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error("nothing drawn");
  return box;
}

/** Opens a block's editor by a press on its chart node, outside its slot. */
async function openEditor(page: Page, id: string): Promise<void> {
  await page.locator(`[data-block="${id}"][data-part="stmt"]`).click({ position: { x: 8, y: 20 } });
  await expect(page.getByTestId("block-editor")).toBeVisible();
}

/** Hovers the lowest pixel of a button's press area until its tip shows, and presses there. */
async function pressUnderTip(page: Page, name: string, tip: string): Promise<void> {
  const box = await getBox(page.getByRole("button", { name, exact: true }));
  await page.mouse.move(box.x + box.width / 2, box.y + box.height + 5);
  await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText(tip);
  await page.waitForFunction(() => document.getAnimations().length === 0);
  await page.mouse.down();
  await page.mouse.up();
}

test.describe("press areas", () => {
  test.beforeEach(async ({ page }) => {
    await seedProgress(page, {});
  });

  test("on the Problem page, in build mode, with the block editor open, and in a run", async ({
    page,
  }) => {
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    await expect(page.getByTestId("chart")).toContainText("i % 15 == 0");
    await expectPressAreas(page);

    await openEditor(page, "fzb-prfz-001");
    await expectPressAreas(page);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("block-editor")).toHaveCount(0);

    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    // The position bar's thumb takes presses 8 px past its circle. It stands under each of these
    // buttons in turn, where it would cover the button's press area if the rows were closer.
    const track = await getBox(page.getByTestId("position"));
    for (const name of ["Back", "Step", "Skip"]) {
      const button = await getBox(page.getByRole("button", { name, exact: true }));
      const x = button.x + button.width / 2;
      await page.mouse.click(x, track.y + track.height / 2);
      await expect
        .poll(async () => {
          const thumb = await getBox(page.locator('[data-slot="slider-thumb"]'));
          return Math.abs(thumb.x + thumb.width / 2 - x);
        })
        .toBeLessThan(6);
      await expectPressAreas(page);
    }
  });

  test("a button's own tip leaves its press area free", async ({ page }) => {
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    const nodes = page.locator("[data-chart-node]");
    await openEditor(page, "fzb-prfz-001");
    const count = await nodes.count();
    await pressUnderTip(page, "Duplicate", "Duplicate");
    await expect(nodes).toHaveCount(count + 1);

    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    const position = page.getByTestId("position-text");
    const before = await position.textContent();
    await pressUnderTip(page, "Step", "Step (→)");
    await expect(position).not.toHaveText(before ?? "");
  });

  test("with a diagnostic's fix in the block editor", async ({ page }) => {
    await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
    await page.goto("/#/p/fizzbuzz");
    await openEditor(page, "dgn-prnt-001");
    const editor = page.getByTestId("block-editor");
    await expect(
      editor.getByRole("button", { name: "Give total a value before it" }),
    ).toBeVisible();
    await expectPressAreas(page);
  });

  test("after Wrong Answer, its case buttons one to a line", async ({ page }) => {
    await seedProgram(page, "max-of-three", createFirstIsLargestProgram());
    await page.goto("/#/p/max-of-three");
    await page.getByTestId("tab-result").click();
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByTestId("verdict")).toHaveText("Wrong Answer");
    const cases = page.getByTestId("case-chips").locator("[data-chip]");
    await expect(cases).toHaveCount(4);
    const tops = await cases.evaluateAll((chips) =>
      chips.map((chip) => chip.getBoundingClientRect().top),
    );
    expect(new Set(tops).size).toBe(4);
    await expectPressAreas(page);
  });

  test("after Accepted", async ({ page }) => {
    await seedProgram(page, "max-of-three", readSolution("max-of-three"));
    await page.goto("/#/p/max-of-three");
    await page.getByTestId("tab-result").click();
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByTestId("verdict")).toHaveText("Accepted");
    await expect(page.getByRole("button", { name: "Next problem →" })).toBeVisible();
    await expectPressAreas(page);
  });

  test("on the Playground page", async ({ page }) => {
    const index: Record<string, { edited: number }> = {};
    for (const [id, title] of [
      ["play-first00000001", "First"],
      ["play-second0000001", "Second"],
      ["play-third00000001", "Third"],
    ] as const) {
      index[id] = { edited: Date.parse("2026-10-07T14:05:00") };
      await seedProgram(page, id, { ...createStoredProgram([]), title });
    }
    await seedPlayground(page, index);
    await page.goto("/#/play");
    await expect(page.getByTestId("playground-row")).toHaveCount(3);
    await expectPressAreas(page);
  });
});
