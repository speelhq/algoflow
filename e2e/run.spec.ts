// Run mode on the pre-running driver.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  createNum,
  createStoredProgram,
  seedPlayground,
  seedProgram,
  seedProgress,
  readSolution,
} from "./seed";

/** `step k of N` as numbers. */
async function position(page: Page): Promise<{ k: number; n: number }> {
  const text = (await page.getByTestId("position-text").textContent()) ?? "";
  const [, k, n] = /step (\d+) of (\d+)/.exec(text) ?? [];
  return { k: Number(k), n: Number(n) };
}

/** Runs and pauses at once, so a test starts from a known, early position. */
async function runPaused(page: Page): Promise<void> {
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("position")).toBeVisible();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
}

test.describe("running FizzBuzz", () => {
  test.beforeEach(async ({ page }) => {
    await seedProgress(page, {});
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
  });

  test("Run in the run bar plays, selects Result, and Stop returns", async ({ page }) => {
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByTestId("case-selector")).toContainText("n ← 15");
    await expect(page.getByTestId("tab-result")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await expect.poll(async () => (await position(page)).k).toBeGreaterThan(0);
    expect((await position(page)).n).toBeGreaterThan(50);
    await expect(page.getByTestId("narration")).toBeVisible();
    // The play button takes Run's place: Pause, then Play.
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await expect(page.getByRole("button", { name: "Play", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Run", exact: true })).toHaveCount(0);
    await page.getByRole("button", { name: "Stop", exact: true }).click();
    await expect(page.getByTestId("position")).toHaveCount(0);
    await expect(page.getByTestId("narration")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Run", exact: true })).toBeVisible();
  });

  test("Expected lines beyond the printed output are muted until the end", async ({ page }) => {
    await runPaused(page);
    const rows = page.getByTestId("output-row");
    const printed = await rows.evaluateAll(
      (all) => all.filter((row) => (row.firstElementChild?.textContent ?? "") !== "").length,
    );
    const muted = page.getByTestId("output-rows").locator("[data-muted]");
    expect(await muted.count()).toBe((await rows.count()) - printed);
    expect(await muted.count()).toBeGreaterThan(0);
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
    await expect(muted).toHaveCount(0);
  });

  test("Step and Back move one step; the keys do the same", async ({ page }) => {
    await runPaused(page);
    const { k } = await position(page);
    await page.getByRole("button", { name: "Step", exact: true }).click();
    await expect(page.getByTestId("position-text")).toHaveText(new RegExp(`step ${k + 1} of`));
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.getByTestId("position-text")).toHaveText(new RegExp(`step ${k} of`));
    await page.keyboard.press("ArrowRight");
    await expect(page.getByTestId("position-text")).toHaveText(new RegExp(`step ${k + 1} of`));
    await page.keyboard.press("ArrowLeft");
    await expect(page.getByTestId("position-text")).toHaveText(new RegExp(`step ${k} of`));
  });

  test("a click sets the breakpoint, Skip pauses there, and a second click clears it", async ({
    page,
  }) => {
    await runPaused(page);
    const fizz = page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]');
    await fizz.click();
    await expect(page.getByTestId("breakpoint")).toBeVisible();
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(fizz).toHaveAttribute("data-current", "running");
    await expect(page.getByTestId("narration")).toHaveText('Printed "Fizz"');
    await expect(page.getByTestId("variables")).toContainText("i ← 3");
    await fizz.click();
    await expect(page.getByTestId("breakpoint")).toHaveCount(0);
  });

  test("the end of the position bar finishes the run, judged against the case", async ({
    page,
  }) => {
    await runPaused(page);
    const slider = page.getByTestId("position").getByRole("slider");
    await slider.focus();
    await page.keyboard.press("End");
    const { n } = await position(page);
    await expect(page.getByTestId("position-text")).toHaveText(`step ${n} of ${n}`);
    await expect(page.getByTestId("narration")).toHaveText(`Finished in ${n} steps`);
    await expect(page.getByTestId("case-verdict")).toHaveText("This case passes");
    await expect(page.getByTestId("output-row")).toHaveCount(15);
    // At the last step the play button replays from step 0.
    await page.getByRole("button", { name: "Replay", exact: true }).click();
    await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    expect((await position(page)).k).toBeLessThan(n);
  });

  test("the speed is a menu of three, Normal at first, in build mode and while running", async ({
    page,
  }) => {
    const speed = page.getByTestId("speed");
    await expect(speed).toContainText("Normal");
    await speed.click();
    await page.getByRole("menuitemradio", { name: "Slow" }).click();
    await expect(speed).toContainText("Slow");
    await runPaused(page);
    await speed.click();
    await expect(page.getByRole("menuitemradio", { name: "Slow" })).toBeChecked();
    await page.getByRole("menuitemradio", { name: "Fast" }).click();
    await expect(speed).toContainText("Fast");
  });

  test("the narration stands in Result under Step, above Variables", async ({ page }) => {
    await runPaused(page);
    const narration = await page.getByTestId("narration").boundingBox();
    const variables = await page.getByTestId("variables").boundingBox();
    const panel = await page.getByTestId("panel").boundingBox();
    if (!narration || !variables || !panel) throw new Error("not drawn");
    expect(narration.x + narration.width).toBeLessThanOrEqual(panel.x + panel.width);
    expect(narration.y + narration.height).toBeLessThanOrEqual(variables.y);
    await expect(page.getByTestId("result-tab")).toContainText("Step");
  });

  test("in build mode the run bar shows every button, those that can't act disabled with why", async ({
    page,
  }) => {
    const bar = page.getByTestId("run-bar");
    for (const name of ["Back", "Step", "Skip", "Stop"]) {
      const button = bar.getByRole("button", { name, exact: true });
      await expect(button).toBeDisabled();
      // The tooltip is on the button's wrapper, because a disabled button takes no pointer.
      await button.locator("xpath=..").hover();
      await expect(page.locator('[data-slot="tooltip-content"]')).toHaveText(
        "Run the program first",
      );
      await page.mouse.move(0, 0);
      await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0);
    }
    const run = bar.getByRole("button", { name: "Run", exact: true });
    await expect(run).toBeEnabled();
    // Run shows its name, so it has no tooltip.
    await run.hover();
    await page.waitForTimeout(800);
    await expect(page.locator('[data-slot="tooltip-content"]')).toHaveCount(0);
  });

  test("the play button stays in place when a run starts, and the chart starts below the run bar", async ({
    page,
  }) => {
    const play = page.getByTestId("run-bar").getByRole("button").first();
    const before = await play.boundingBox();
    const chart = page.getByTestId("chart");
    const start = page.locator("[data-chart-node]").first();
    const top = (await chart.boundingBox())?.y;
    const startTop = (await start.boundingBox())?.y;
    await runPaused(page);
    expect(await play.boundingBox()).toEqual(before);
    // On open, the run bar in run mode covers no part of the chart, which stays where it was. A
    // taken chart node's ring is half a pixel wider, so its box may grow by that much.
    const bar = await page.getByTestId("run-bar").boundingBox();
    const node = await start.boundingBox();
    if (!bar || !node || top === undefined || startTop === undefined) throw new Error("not drawn");
    expect((await chart.boundingBox())?.y).toBe(top);
    expect(Math.abs(node.y - startTop)).toBeLessThanOrEqual(0.5);
    expect(bar.y + bar.height).toBeLessThanOrEqual(node.y);
  });
  test("once the run has ended, a click on a slot opens the editor on that slot", async ({
    page,
  }) => {
    await runPaused(page);
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
    await page
      .locator('[data-block="fzb-if15-001"][data-part="cond"] tspan[data-block-slot="cond"]')
      .first()
      .click();
    await expect(page.getByTestId("position")).toHaveCount(0);
    await expect(page.getByTestId("block-editor").locator("[data-value-line]")).toBeFocused();
  });

  test("Esc clears the breakpoint first, then stops", async ({ page }) => {
    await runPaused(page);
    await page.locator('[data-block="fzb-prfz-001"][data-part="stmt"]').click();
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("breakpoint")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("position")).toHaveCount(0);
  });
});

test("while running, the case and the solution stay put", async ({ page }) => {
  await seedProgress(page, {});
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  await runPaused(page);
  await expect(page.getByTestId("case-selector")).toBeDisabled();
  await expect(page.getByTestId("input-chart-node")).toHaveCount(0);
  await page.getByTestId("tab-problem").click();
  await expect(page.getByRole("button", { name: "Show solution" })).toBeDisabled();
  await page.getByRole("button", { name: "Stop", exact: true }).click();
  await expect(page.getByRole("button", { name: "Show solution" })).toBeEnabled();
});

/** A bubble sort of `nums ← [3, 1, 2]`: two passes, the inner loop re-entered on each. */
function createSortProgram(): Record<string, unknown> {
  // A part of a node takes the node's id with its last character replaced, so both ids are 12 long.
  const part = (id: string, mark: string) => `${id.slice(0, -1)}${mark}`;
  const num = (id: string, value: number) => ({
    id,
    type: "num",
    value,
    float: false,
    raw: String(value),
  });
  const nums = (id: string) => ({ id, type: "var", name: "nums" });
  const j = (id: string) => ({ id, type: "var", name: "j" });
  const at = (id: string, index: unknown) => ({
    id,
    type: "index",
    list: nums(part(id, "l")),
    index,
  });
  const next = (id: string) => ({
    id,
    type: "binop",
    op: "+",
    left: j(part(id, "j")),
    right: num(part(id, "n"), 1),
  });
  const swap = {
    id: "srt-swap-001",
    type: "swap",
    a: at("srt-swpa-001", j("srt-swpj-001")),
    b: at("srt-swpb-001", next("srt-swpn-001")),
  };
  const check = {
    id: "srt-ifgt-001",
    type: "if",
    cond: {
      id: "srt-gt00-001",
      type: "binop",
      op: ">",
      left: at("srt-left-001", j("srt-lftj-001")),
      right: at("srt-rght-001", next("srt-rgtn-001")),
    },
    then: [swap],
    else: [],
  };
  const inner = {
    id: "srt-innr-001",
    type: "each",
    var: { id: "srt-jvar-001", type: "var", name: "j" },
    values: {
      id: "srt-jrng-001",
      type: "call",
      fn: "range",
      args: [
        {
          id: "srt-jstp-001",
          type: "binop",
          op: "-",
          left: num("srt-two0-001", 2),
          right: { id: "srt-ivar-002", type: "var", name: "i" },
        },
      ],
    },
    body: [check],
  };
  const outer = {
    id: "srt-outr-001",
    type: "each",
    var: { id: "srt-ivar-001", type: "var", name: "i" },
    values: { id: "srt-irng-001", type: "call", fn: "range", args: [num("srt-two0-002", 2)] },
    body: [inner],
  };
  const start = {
    id: "srt-nums-001",
    type: "assign",
    target: nums("srt-tgt0-001"),
    value: {
      id: "srt-list-001",
      type: "list",
      items: [num("srt-itm0-001", 3), num("srt-itm1-001", 1), num("srt-itm2-001", 2)],
    },
  };
  return { ...createStoredProgram([start, outer]), title: "Sort" };
}

test("a sort steps one chart node at a time, through both passes of its inner loop", async ({
  page,
}) => {
  await seedProgress(page, {});
  const id = "play-sort00001";
  await seedProgram(page, id, createSortProgram());
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await runPaused(page);
  const slider = page.getByTestId("position").getByRole("slider");
  await slider.focus();
  await page.keyboard.press("Home");
  await expect(page.getByTestId("position-text")).toHaveText("step 0 of 19");

  const nodes = [
    ["srt-nums-001", "stmt"],
    ["srt-outr-001", "check"],
    ["srt-outr-001", "take"],
    ["srt-innr-001", "check"],
    ["srt-innr-001", "take"],
    ["srt-ifgt-001", "cond"],
    ["srt-swap-001", "stmt"],
    ["srt-innr-001", "check"],
    ["srt-innr-001", "take"],
    ["srt-ifgt-001", "cond"],
    ["srt-swap-001", "stmt"],
    ["srt-innr-001", "check"],
    ["srt-outr-001", "check"],
    ["srt-outr-001", "take"],
    ["srt-innr-001", "check"],
    ["srt-innr-001", "take"],
    ["srt-ifgt-001", "cond"],
    ["srt-innr-001", "check"],
  ] as const;
  const narration: Record<number, string> = {
    3: "Pass 1: i is 0",
    6: "3 > 1 ? Yes",
    7: "Swapped nums[0] and nums[1]",
    14: "Pass 2: i is 1",
    17: "1 > 2 ? No",
  };
  const step = page.getByRole("button", { name: "Step", exact: true });
  const current = page.locator("[data-current]");
  for (const [index, [block, part]] of nodes.entries()) {
    await step.click();
    await expect(page.getByTestId("position-text")).toHaveText(`step ${index + 1} of 19`);
    await expect(current).toHaveAttribute("data-block", block);
    await expect(current).toHaveAttribute("data-part", part);
    const sentence = narration[index + 1];
    if (sentence !== undefined) await expect(page.getByTestId("narration")).toHaveText(sentence);
  }
  // The last visit, the outer check that answers No, ends the run.
  await step.click();
  await expect(page.getByTestId("narration")).toHaveText("Finished in 19 steps");
  await expect(page.getByTestId("variables")).toContainText("nums ← [1, 2, 3]");
});

test("reopening a problem selects its first case again", async ({ page }) => {
  await seedProgress(page, {});
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("input-chart-node").click();
  await page.getByRole("menuitem", { name: "n ← 3" }).click();
  await expect(page.getByTestId("chart")).toContainText("Input n ← 3");
  await page.getByRole("link", { name: "← Problems" }).click();
  await page.getByTestId("problem-row-fizzbuzz").click();
  await expect(page.getByTestId("chart")).toContainText("Input n ← 15");
});

test("before any run, Result shows the case and its Expected, and no Step or Variables", async ({
  page,
}) => {
  await seedProgress(page, {});
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("tab-result").click();
  await expect(page.getByTestId("case-selector")).toHaveText(/n ← 15/);
  await expect(page.getByTestId("output-row").nth(2)).toHaveText("Fizz");
  await expect(page.getByTestId("result-tab")).not.toContainText("Run to see the values");
  await expect(page.getByTestId("narration")).toHaveCount(0);
  await expect(page.getByTestId("variables")).toHaveCount(0);
});

test.describe("the variable rows of sum-to-n", () => {
  test.beforeEach(async ({ page }) => {
    await seedProgress(page, {});
  });

  /** Opens sum-to-n with `main` stored, runs it, and goes to its last step. */
  async function runToEnd(page: Page, main: unknown[]): Promise<void> {
    await seedProgram(page, "sum-to-n", createStoredProgram(main));
    await page.goto("/#/p/sum-to-n");
    await runPaused(page);
    await page.getByTestId("position").getByRole("slider").focus();
    await page.keyboard.press("End");
    await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  }

  const solution = readSolution("sum-to-n").main as Array<Record<string, unknown>>;
  const row = (page: Page) => page.getByTestId("variable-rows").getByTestId("variable-row");

  test("a run that ends right shows the variable's row beside its expected value", async ({
    page,
  }) => {
    await runToEnd(page, solution);
    await expect(page.getByTestId("case-verdict")).toHaveText("This case passes");
    await expect(row(page).locator("span")).toHaveText(["total ← 55", "total ← 55"]);
    await expect(row(page)).not.toHaveAttribute("data-differs");
  });

  test("a run that ends wrong marks the variable's row", async ({ page }) => {
    const [init, ...rest] = solution;
    await runToEnd(page, [{ ...init, value: createNum("sum-one-0001", 1) }, ...rest]);
    await expect(page.getByTestId("case-verdict")).toHaveText("This case does not pass");
    await expect(row(page).locator("span")).toHaveText(["total ← 56", "total ← 55"]);
    await expect(row(page)).toHaveAttribute("data-differs", "true");
  });
});

test("Run opens a collapsed panel on Result", async ({ page }) => {
  await seedProgress(page, {});
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Collapse the panel" }).click();
  await expect(page.getByTestId("panel")).toHaveAttribute("data-collapsed");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("panel")).not.toHaveAttribute("data-collapsed");
  await expect(page.getByTestId("tab-result")).toHaveAttribute("aria-selected", "true");
});

test.describe("with the panel at half of a window 1280 px wide", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("every control of the run bar lies inside the window, Stop and the speed as icons", async ({
    page,
  }) => {
    await seedProgress(page, {});
    await page.addInitScript(() => {
      localStorage.setItem(
        "algoflow:layout",
        JSON.stringify({ panel: 640, collapsed: false, speed: 4 }),
      );
    });
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    const buttons = page.getByTestId("run-bar").getByRole("button");
    await expect(buttons).toHaveCount(6);
    for (const button of await buttons.all()) {
      const box = await button.boundingBox();
      if (!box) throw new Error("not drawn");
      expect(box.x + box.width).toBeLessThanOrEqual(1280);
    }
    // Below a canvas of 800 px, the words of Stop and the speed are for a screen reader only.
    await expect(page.getByTestId("run-bar").getByText("Stop", { exact: true })).toHaveCSS(
      "position",
      "absolute",
    );
  });
});

test("Run with a diagnostic leads to its node instead of running", async ({ page }) => {
  await seedProgress(page, {});
  const assign = {
    id: "asg-empty-01",
    type: "assign",
    target: { id: "run-tgt-0001", type: "var", name: "x" },
    value: { id: "val-empty-01", type: "draft", text: "" },
  };
  await seedProgram(page, "fizzbuzz", createStoredProgram([assign]));
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  // A draft's message is on the explanation line, and its field draws a red border (`editor.md`,
  // Value line, Drafts).
  const explanation = page.getByTestId("block-editor").getByTestId("explanation");
  await expect(explanation).toContainText("Fill in this field.");
  // The value's line, after the target's; the target's draws no red border.
  const fields = page.getByTestId("block-editor").locator("[data-value-line]");
  await expect(fields.last()).toHaveAttribute("aria-invalid", "true");
  await expect(fields.first()).not.toHaveAttribute("aria-invalid");
  // They stay while the editor closes and opens again.
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("block-editor")).toHaveCount(0);
  await page
    .locator('[data-block="asg-empty-01"][data-part="stmt"]')
    .click({ position: { x: 8, y: 20 } });
  await expect(fields.last()).toHaveAttribute("aria-invalid", "true");
  await expect(explanation).toContainText("Fill in this field.");
  // Once the slot is filled the message and the red border are gone.
  await fields.last().click();
  await page.keyboard.type("1");
  await expect(explanation).not.toContainText("Fill in this field.");
  await expect(fields.last()).not.toHaveAttribute("aria-invalid");
  await expect(page.locator('[data-block="asg-empty-01"][data-part="stmt"]')).toHaveAttribute(
    "data-selected",
    "true",
  );
  await expect(page.getByTestId("position")).toHaveCount(0);
});

test("a runtime error outlines its chart node and says its message, and playback stops", async ({
  page,
}) => {
  await seedProgress(page, {});
  const divide = {
    id: "asg-divz-001",
    type: "assign",
    target: { id: "run-tgt-0002", type: "var", name: "x" },
    value: {
      id: "div-divz-001",
      type: "binop",
      op: "/",
      left: createNum("one-divz-001", 1),
      right: createNum("zro-divz-001", 0),
    },
  };
  await seedProgram(page, "fizzbuzz", createStoredProgram([divide]));
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.locator('[data-block="asg-divz-001"][data-part="stmt"]')).toHaveAttribute(
    "data-current",
    "error",
  );
  await expect(page.getByTestId("run-error")).toHaveText("Cannot divide by zero");
  await expect(page.getByRole("button", { name: "Replay", exact: true })).toBeVisible();
});

test("a run that never ends shows the event limit's message as playback starts", async ({
  page,
}) => {
  await seedProgress(page, {});
  const loop = {
    id: "whl-endless1",
    type: "while",
    cond: { id: "cnd-endless1", type: "bool", value: true },
    body: [],
  };
  await seedProgram(page, "fizzbuzz", createStoredProgram([loop]));
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("endless")).toBeVisible({ timeout: 30_000 });
  // The error's message alone, and no count the position bar would contradict.
  await expect(page.getByTestId("endless")).toHaveText(
    "This run went on too long and was stopped. A loop may never end, or the program may do too much work",
  );
  // The notice makes the run bar taller, and the chart keeps a margin as high as the run bar.
  await expect
    .poll(async () => {
      const bar = await page.getByTestId("run-bar").boundingBox();
      const start = await page.locator("[data-chart-node]").first().boundingBox();
      return bar && start ? start.y - (bar.y + bar.height) : -1;
    })
    .toBeGreaterThanOrEqual(0);
});
