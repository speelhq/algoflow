// One screenshot per screen state, and per state of a part that opens over the canvas, written to
// e2e/screenshots/ for review by `pnpm screenshots` and under test-results/ by any other run. Drawn
// at 1280 × 800, the size that docs/design/README.md gives a design and its screenshot.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  createBubbleSortProgram,
  createDeclareFirstProgram,
  createFirstIsLargestProgram,
  createNum,
  createStoredProgram,
  seedPlayground,
  seedProgram,
  seedProgress,
  readSolution,
} from "./seed";

/** Where the screenshot `name` goes: the tracked folder only when snapshots are being updated. */
function shot(name: string): string {
  const info = test.info();
  const asked = info.config.updateSnapshots === "all" || info.config.updateSnapshots === "changed";
  return asked ? `e2e/screenshots/${name}.png` : info.outputPath(`${name}.png`);
}

test.use({ viewport: { width: 1280, height: 800 } });

test("First launch", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Add your first block" })).toBeVisible();
  await page.screenshot({ path: shot("first-launch"), animations: "disabled" });
});

test("Problems", async ({ page }) => {
  await seedProgress(page, {
    hello: { status: "solved", hints: 0, solution: false },
    "sum-to-n": { status: "solved", hints: 0, solution: false },
    fizzbuzz: { status: "attempted", hints: 1, solution: false },
  });
  await page.goto("/#/");
  await expect(page.getByTestId("problems")).toBeVisible();
  await page.screenshot({ path: shot("problems"), animations: "disabled" });
});

test.describe("FizzBuzz", () => {
  test.beforeEach(async ({ page }) => {
    await seedProgress(page, { fizzbuzz: { status: "attempted", hints: 1, solution: false } });
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  });

  test("Build", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await expect(page.getByTestId("chart")).toContainText("i % 15 == 0");
    await page.screenshot({ path: shot("build"), animations: "disabled" });
  });

  test("Solution", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "Show solution" }).click();
    await expect(page.getByTestId("solution-band")).toBeVisible();
    await page.screenshot({ path: shot("solution"), animations: "disabled" });
  });

  test("Run", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.locator('[data-block="fzb-if03-001"][data-part="cond"]').click();
    for (let pass = 0; pass < 3; pass += 1) {
      await page.getByRole("button", { name: "Skip", exact: true }).click();
      await expect(page.getByTestId("variables")).toContainText(`i ← ${pass + 1}`);
    }
    await expect(page.getByTestId("narration")).toHaveText("3 % 3 == 0 ? Yes");
    await page.screenshot({ path: shot("run"), animations: "disabled" });
  });

  test("Accepted", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByTestId("tab-result").click();
    await page.getByRole("button", { name: "Submit" }).click();
    await expect(page.getByTestId("verdict")).toHaveText("Accepted");
    await page.screenshot({ path: shot("accepted"), animations: "disabled" });
  });

  test("Python tab", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByTestId("tab-python").click();
    await page.getByTestId("python-line").nth(4).click();
    await expect(page.locator('[data-block="fzb-if03-001"][data-part="cond"]')).toHaveAttribute(
      "data-selected",
      "true",
    );
    await page.screenshot({ path: shot("python"), animations: "disabled" });
  });

  test("Block menu", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.locator('[data-testid="connector"][data-place="main/main/0"]').click();
    await expect(page.getByTestId("block-menu")).toBeVisible();
    await page.screenshot({ path: shot("block-menu"), animations: "disabled" });
  });

  test("Block menu's list methods", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.locator('[data-testid="connector"][data-place="main/main/0"]').click();
    await page.keyboard.type("add an item");
    await expect(page.locator('[data-entry="method:insert"]')).toBeVisible();
    await page.screenshot({ path: shot("block-menu-lists"), animations: "disabled" });
  });

  test("Block menu with an entry's help", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.locator('[data-testid="connector"][data-place="main/main/0"]').click();
    await page.locator('[data-entry="print"]').hover();
    await expect(page.locator('[data-slot="tooltip-content"]')).toBeVisible();
    await page.screenshot({ path: shot("block-menu-help"), animations: "disabled" });
  });

  test("Run bar with Step's tooltip", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.getByRole("button", { name: "Step", exact: true }).hover();
    await expect(page.locator('[data-slot="tooltip-content"]')).toBeVisible();
    await page.screenshot({ path: shot("run-tooltip"), animations: "disabled" });
  });

  test("Input chart node's menu", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByTestId("input-chart-node").click();
    await expect(page.getByRole("menuitem", { name: "n ← 3" })).toBeVisible();
    await page.screenshot({ path: shot("input-menu"), animations: "disabled" });
  });
});

test("Wrong Answer", async ({ page }) => {
  await seedProgress(page, { fizzbuzz: { status: "attempted", hints: 0, solution: false } });
  const program = readSolution("fizzbuzz");
  const [loop] = program.main as Array<{ values: { args: unknown[] } }>;
  if (loop) {
    loop.values.args[0] = { id: "fzb-one0-001", type: "num", value: 0, float: false, raw: "0" };
  }
  await seedProgram(page, "fizzbuzz", program);
  await page.goto("/#/p/fizzbuzz");
  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Wrong Answer");
  await page.screenshot({ path: shot("wrong"), animations: "disabled" });
});

test("Wrong Answer with a case to a line", async ({ page }) => {
  await seedProgress(page, { "max-of-three": { status: "attempted", hints: 0, solution: false } });
  await seedProgram(page, "max-of-three", createFirstIsLargestProgram());
  await page.goto("/#/p/max-of-three");
  await page.getByTestId("tab-result").click();
  await page.getByRole("button", { name: "Submit" }).click();
  await expect(page.getByTestId("verdict")).toHaveText("Wrong Answer");
  await page.screenshot({ path: shot("wrong-cases"), animations: "disabled" });
});

test("Playground", async ({ page }) => {
  await seedProgress(page, {});
  const programs = [
    ["play-fizzbuzz00001", "FizzBuzz up to 100", "2026-10-07T14:05:00"],
    ["play-squares000001", "Sum of squares", "2026-10-06T18:40:00"],
    ["play-untitled00001", "Untitled", "2026-10-06T09:12:00"],
    ["play-hello00000001", "Hello, everyone", "2026-10-03T16:58:00"],
  ] as const;
  const index: Record<string, { edited: number }> = {};
  for (const [id, title, time] of programs) {
    index[id] = { edited: new Date(time).getTime() };
    await seedProgram(page, id, { ...createStoredProgram([]), title });
  }
  await seedPlayground(page, index);
  await page.goto("/#/play");
  await expect(page.getByTestId("playground-row")).toHaveCount(4);
  await page.screenshot({ path: shot("playground"), animations: "disabled" });
});

test("Block menu with the program's own functions", async ({ page }) => {
  await seedProgress(page, { fizzbuzz: { status: "attempted", hints: 0, solution: false } });
  const greet = { id: "shf-func-001", name: "greet", params: ["name"], body: [] };
  await seedProgram(page, "fizzbuzz", { ...readSolution("fizzbuzz"), functions: [greet] });
  await page.goto("/#/p/fizzbuzz");
  await page.locator('[data-testid="connector"][data-place="main/main/0"]').click();
  const own = page.getByRole("group", { name: "Your functions" });
  await own.scrollIntoViewIfNeeded();
  await expect(own.getByRole("option", { name: /greet/ })).toBeInViewport();
  await page.screenshot({ path: shot("block-menu-program"), animations: "disabled" });
});

test("Diagnostic", async ({ page }) => {
  await seedProgress(page, {});
  await seedProgram(page, "fizzbuzz", createDeclareFirstProgram());
  await page.goto("/#/p/fizzbuzz");
  await page.locator('[data-block="dgn-prnt-001"][data-part="stmt"]').hover();
  await expect(page.getByTestId("diagnostic-message")).toBeVisible();
  await page.screenshot({ path: shot("diagnostic"), animations: "disabled" });
});

test("Playground program", async ({ page }) => {
  await seedProgress(page, {});
  const id = "play-squares000001";
  const square = {
    id: "shp-prnt-001",
    type: "print",
    args: [
      {
        id: "shp-mult-001",
        type: "binop",
        op: "*",
        left: { id: "shp-num0-001", type: "num", value: 7, float: false, raw: "7" },
        right: { id: "shp-num0-002", type: "num", value: 7, float: false, raw: "7" },
      },
    ],
  };
  await seedProgram(page, id, { ...createStoredProgram([square]), title: "Seven squared" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await expect(page.getByTestId("chart")).toBeVisible();
  await page.screenshot({ path: shot("playground-program"), animations: "disabled" });
});

test("Variables, each variable on one row and a list's row open", async ({ page }) => {
  await seedProgress(page, {});
  const id = "play-bubblesort01";
  await seedProgram(page, id, { ...createBubbleSortProgram(), title: "Bubble sort" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  const swap = page.locator('[data-block="bbl-swap-001"][data-part="stmt"]');
  await swap.click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText("Swapped nums[0] and nums[1]");
  await swap.click();
  await expect(page.getByTestId("breakpoint")).toHaveCount(0);
  await page.screenshot({ path: shot("variables"), animations: "disabled" });
  await page.getByRole("button", { name: "Show the items of nums", exact: true }).click();
  await expect(page.getByTestId("item-line")).toHaveText(["0: 1", "1: 3", "2: 2"]);
  await page.screenshot({ path: shot("variables-open"), animations: "disabled" });
});

test("Variables, a row cut at the panel's edge", async ({ page }) => {
  await seedProgress(page, {});
  const id = "play-longrow00001";
  const flags = [false, false, true, true, false, true, false, true, false, false, false, true];
  const isPrime = {
    id: "lng-asgn-001",
    type: "assign",
    target: { id: "lng-targ-001", type: "var", name: "is_prime" },
    value: {
      id: "lng-list-001",
      type: "list",
      items: flags.map((value, i) => ({
        id: `lng-bool-${String(i).padStart(3, "0")}`,
        type: "bool",
        value,
      })),
    },
  };
  const n = {
    id: "lng-asgn-002",
    type: "assign",
    target: { id: "lng-targ-002", type: "var", name: "n" },
    value: createNum("lng-num0-001", 11),
  };
  await seedProgram(page, id, { ...createStoredProgram([isPrime, n]), title: "Long row" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  await page.screenshot({ path: shot("variables-cut"), animations: "disabled" });
});

test("Variables, a long list opened into ranges", async ({ page }) => {
  await seedProgress(page, {});
  const id = "play-ranges00001";
  const big = {
    id: "rng-asgn-001",
    type: "assign",
    target: { id: "rng-targ-001", type: "var", name: "big" },
    value: {
      id: "rng-call-001",
      type: "call",
      fn: "range",
      args: [
        createNum("rng-num0-001", 0),
        createNum("rng-num0-002", 450),
        createNum("rng-num0-003", 3),
      ],
    },
  };
  await seedProgram(page, id, { ...createStoredProgram([big]), title: "Ranges" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  await page.getByRole("button", { name: "Show the items of big", exact: true }).click();
  await page.getByRole("button", { name: "Show the items of big[100 … 149]", exact: true }).click();
  await expect(page.getByTestId("item-line").nth(2)).toHaveText("100: 300");
  await page.screenshot({ path: shot("variables-ranges"), animations: "disabled" });
});

test("Variables, a comparison's reads and a swap's writes highlighted", async ({ page }) => {
  await seedProgress(page, {});
  const id = "play-bubblesort01";
  await seedProgram(page, id, { ...createBubbleSortProgram(), title: "Bubble sort" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByTestId("position").getByRole("slider").focus();
  await page.keyboard.press("Home");
  // Every animation held where it starts, so each step's highlight stays as the step starts it,
  // since a screenshot that disables animations draws it ended.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });
  const compare = page.locator('[data-block="bbl-ifgt-001"][data-part="cond"]');
  await compare.click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText("3 > 1 ? Yes");
  await compare.click();
  await expect(page.getByTestId("breakpoint")).toHaveCount(0);
  const variables = page.getByTestId("variables");
  const nums = variables.getByTestId("variable-row").filter({ hasText: "nums" });
  await expect(nums).toHaveAttribute("data-highlight", "read");
  await page.screenshot({ path: shot("variables-highlight-closed"), animations: "allow" });
  await page.getByRole("button", { name: "Show the items of nums", exact: true }).click();
  const items = variables.getByTestId("item-line");
  await expect(items.nth(0)).toHaveAttribute("data-highlight", "read");
  await expect(items.nth(1)).toHaveAttribute("data-highlight", "read");
  await page.screenshot({ path: shot("variables-highlight-read"), animations: "allow" });
  await page.getByRole("button", { name: "Step", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText("Swapped nums[0] and nums[1]");
  await expect(items.nth(0)).toHaveAttribute("data-highlight", "write");
  await expect(items.nth(1)).toHaveAttribute("data-highlight", "write");
  await page.screenshot({ path: shot("variables-highlight-write"), animations: "allow" });
});

test("Variables, a step's reads and writes highlighted", async ({ page }) => {
  await seedProgress(page, {});
  const id = "play-highlight001";
  const nums = {
    id: "hlt-asgn-001",
    type: "assign",
    target: { id: "hlt-targ-001", type: "var", name: "nums" },
    value: {
      id: "hlt-list-001",
      type: "list",
      items: [
        createNum("hlt-num0-001", 3),
        createNum("hlt-num0-002", 1),
        createNum("hlt-num0-003", 2),
      ],
    },
  };
  // `range(10, 50)`, a row cut at the panel's edge (`pages.md`, Values on one line).
  const big = {
    id: "hlt-asgn-003",
    type: "assign",
    target: { id: "hlt-targ-003", type: "var", name: "big" },
    value: {
      id: "hlt-call-001",
      type: "call",
      fn: "range",
      args: [createNum("hlt-num1-001", 10), createNum("hlt-num1-002", 50)],
    },
  };
  const item = (key: string, list: string, index: number) => ({
    id: `hlt-${key}-001`,
    type: "index",
    list: { id: `hlt-${key}-002`, type: "var", name: list },
    index: createNum(`hlt-${key}-003`, index),
  });
  const set = {
    id: "hlt-asgn-002",
    type: "assign",
    target: item("tidx", "big", 2),
    value: item("vidx", "nums", 0),
  };
  const out = {
    id: "hlt-prnt-001",
    type: "print",
    args: [{ id: "hlt-prnt-002", type: "var", name: "nums" }],
  };
  await seedProgram(page, id, {
    ...createStoredProgram([nums, big, set, out]),
    title: "Highlight",
  });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByTestId("position").getByRole("slider").focus();
  await page.keyboard.press("Home");
  await page.getByRole("button", { name: "Step", exact: true }).click();
  await page.getByRole("button", { name: "Show the items of nums", exact: true }).click();
  await page.getByRole("button", { name: "Step", exact: true }).click();
  // Every animation held where it starts, so the next step's highlight stays as the step starts it,
  // since a screenshot that disables animations draws it ended.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0 });
  await page.getByRole("button", { name: "Step", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText("big[2] is now 3");
  const variables = page.getByTestId("variables");
  const items = variables.getByTestId("item-line");
  await expect(items.nth(0)).toHaveAttribute("data-highlight", "read");
  const bigRow = variables.getByTestId("variable-row").filter({ hasText: "big" });
  await expect(bigRow).toHaveAttribute("data-highlight", "write");
  // The highlight lasts 300 ms (`views.md`, Highlight).
  const timing = await variables.evaluate((list) => list.getAnimations()[0]?.effect?.getTiming());
  expect(timing?.duration).toBe(300);
  await page.screenshot({ path: shot("variables-highlight"), animations: "allow" });
});

test.describe("Branch on and and or", () => {
  const id = "play-leapyear0001";

  /** The leap year program with `year` set to `year`, open in the Playground. */
  async function openLeapYear(page: Page, year: number): Promise<void> {
    await seedProgress(page, {});
    const num = (key: string, value: number) => ({
      id: `lpy-n${key}-0001`,
      type: "num",
      value,
      float: false,
      raw: String(value),
    });
    const divides = (key: string, by: number, op: string) => ({
      id: `lpy-c${key}-00001`,
      type: "binop",
      op,
      left: {
        id: `lpy-m${key}-00001`,
        type: "binop",
        op: "%",
        left: { id: `lpy-y${key}-00001`, type: "var", name: "year" },
        right: num(`${key}b`, by),
      },
      right: num(`${key}z`, 0),
    });
    const setLeap = (key: string, value: boolean) => ({
      id: `lpy-s${key}-00001`,
      type: "assign",
      target: { id: `lpy-t${key}-00001`, type: "var", name: "is_leap" },
      value: { id: `lpy-v${key}-00001`, type: "bool", value },
    });
    const main = [
      {
        id: "lpy-year-001",
        type: "assign",
        target: { id: "lpy-ytgt-001", type: "var", name: "year" },
        value: num("yr", year),
      },
      {
        id: "lpy-ifst-001",
        type: "if",
        cond: {
          id: "lpy-orop-001",
          type: "binop",
          op: "or",
          left: {
            id: "lpy-andp-001",
            type: "binop",
            op: "and",
            left: divides("a", 4, "=="),
            right: divides("b", 100, "!="),
          },
          right: divides("c", 400, "=="),
        },
        then: [setLeap("y", true)],
        else: [setLeap("n", false)],
      },
    ];
    await seedProgram(page, id, { ...createStoredProgram(main), title: "Leap year" });
    await seedPlayground(page, { [id]: { edited: 0 } });
    await page.goto(`/#/play/${id}`);
    await expect(page.getByTestId("chart")).toBeVisible();
  }

  test("Build", async ({ page }) => {
    await openLeapYear(page, 1900);
    await page.screenshot({ path: shot("branch-and-or"), animations: "disabled" });
  });

  /** Runs to the step of the diamond's answer, the step before `next` is entered, and pauses there. */
  async function runToAnswer(page: Page, next: string): Promise<void> {
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    await page.locator(`[data-block="${next}"][data-part="stmt"]`).click();
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    // Esc clears the breakpoint, which the designs don't draw.
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("breakpoint")).toHaveCount(0);
  }

  /** The diamond's mark and each comparison's, `yes` for ✓ and `no` for ✗, in chart order. */
  async function readMarks(page: Page): Promise<{ diamond: string[]; comparisons: string[] }> {
    const read = (testId: string) =>
      page
        .locator(`[data-testid="${testId}"] [data-mark]`)
        .evaluateAll((icons) => icons.map((icon) => icon.getAttribute("data-mark") ?? ""));
    return { diamond: await read("mark"), comparisons: await read("comparison-mark") };
  }

  test("Run: 1900, which comparison decided", async ({ page }) => {
    await openLeapYear(page, 1900);
    await runToAnswer(page, "lpy-sn-00001");
    await expect(page.getByTestId("narration")).toContainText("? No");
    await expect
      .poll(() => readMarks(page))
      .toEqual({
        diamond: ["no"],
        comparisons: ["yes", "no", "no"],
      });
    await page.screenshot({ path: shot("branch-run-1900"), animations: "disabled" });
  });

  test("Run: 2024, a comparison never checked", async ({ page }) => {
    await openLeapYear(page, 2024);
    await runToAnswer(page, "lpy-sy-00001");
    await expect(page.getByTestId("narration")).toContainText("? Yes");
    await expect
      .poll(() => readMarks(page))
      .toEqual({ diamond: ["yes"], comparisons: ["yes", "yes"] });
    await page.screenshot({ path: shot("branch-run-2024"), animations: "disabled" });
  });
});

test.describe("Block editor", () => {
  const editor = (page: Page) => page.getByTestId("block-editor");
  const list = (page: Page) => editor(page).getByTestId("value-list");

  test.beforeEach(async ({ page }) => {
    await seedProgress(page, { "sum-to-n": { status: "attempted", hints: 0, solution: false } });
    const [init, loop] = readSolution("sum-to-n").main as Array<Record<string, unknown>>;
    const nums = {
      id: "she-nums-001",
      type: "assign",
      target: { id: "she-tgt-0001", type: "var", name: "nums" },
      value: {
        id: "she-list-001",
        type: "list",
        items: [3, 1, 2].map((value, i) => ({
          id: `she-item-00${i}`,
          type: "num",
          value,
          float: false,
          raw: String(value),
        })),
      },
    };
    await seedProgram(page, "sum-to-n", createStoredProgram([init, nums, { ...loop, body: [] }]));
    await page.goto("/#/p/sum-to-n");
  });

  /** Inserts the block `entry` into the loop's empty body, which opens its editor. */
  async function insert(page: Page, entry: string): Promise<void> {
    await page.locator('[data-testid="connector"][data-place="sum-loop-001/body/0"]').click();
    await page.getByTestId("block-menu").locator(`[data-entry="${entry}"]`).click();
    await expect(editor(page)).toBeVisible();
  }

  test("on the editor itself", async ({ page }) => {
    await insert(page, "assign");
    await page.keyboard.type("total");
    await page.keyboard.press("Enter");
    await page.keyboard.type("0");
    // Tab past the last field gives the editor itself the keyboard.
    await page.keyboard.press("Tab");
    await expect(page.getByRole("dialog", { name: "Edit block" })).toBeFocused();
    await expect(editor(page).getByTestId("explanation")).toContainText("closes the editor");
    await page.screenshot({ path: shot("editor-itself"), animations: "disabled" });
  });

  test("an empty assignment", async ({ page }) => {
    await insert(page, "assign");
    // Each empty field reads its slot's hint, and the target has the keyboard.
    const fields = editor(page).locator("[data-value-line]");
    await expect(fields.first()).toHaveAttribute("placeholder", "variable");
    await expect(fields.last()).toHaveAttribute("placeholder", "value");
    await expect(fields.first()).toBeFocused();
    await page.screenshot({ path: shot("editor-empty"), animations: "disabled" });
  });

  test("Run led to an empty slot", async ({ page }) => {
    await insert(page, "if");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(editor(page).locator("[data-value-line]")).toHaveAttribute("aria-invalid", "true");
    await expect(editor(page).getByTestId("explanation")).toContainText("Fill in this field.");
    await page.screenshot({ path: shot("editor-led"), animations: "disabled" });
  });

  test("choosing a variable", async ({ page }) => {
    await insert(page, "assign");
    await page.keyboard.type("to");
    await expect(list(page)).toContainText("New variable");
    await page.screenshot({ path: shot("editor-name"), animations: "disabled" });
  });

  test("where a value is expected", async ({ page }) => {
    await insert(page, "assign");
    await page.keyboard.type("total");
    await page.keyboard.press("Enter");
    await expect(list(page)).toContainText("Variables");
    await page.screenshot({ path: shot("editor-value"), animations: "disabled" });
  });

  test("typing", async ({ page }) => {
    await insert(page, "assign");
    await page.keyboard.type("total");
    await page.keyboard.press("Enter");
    await page.keyboard.type("total + i");
    await expect(editor(page).locator("[data-value-line]").last()).toHaveValue("total + i");
    await page.screenshot({ path: shot("editor-typing"), animations: "disabled" });
  });

  test("after a number", async ({ page }) => {
    await insert(page, "assign");
    await page.keyboard.type("total");
    await page.keyboard.press("Enter");
    await page.keyboard.type("1");
    await expect(list(page)).toContainText("Add");
    await page.screenshot({ path: shot("editor-number"), animations: "disabled" });
  });

  test("after a list", async ({ page }) => {
    await insert(page, "assign");
    await page.keyboard.type("total");
    await page.keyboard.press("Enter");
    await page.keyboard.type("[1,2]");
    await expect(list(page)).toContainText("Items");
    await page.screenshot({ path: shot("editor-list"), animations: "disabled" });
  });

  test("after a check", async ({ page }) => {
    await insert(page, "if");
    await page.keyboard.type("i%3==0");
    await expect(list(page)).toContainText("And");
    await page.screenshot({ path: shot("editor-check"), animations: "disabled" });
  });

  test("a loop inside a loop", async ({ page }) => {
    await insert(page, "each.count");
    // The variable, `j`, is drawn as text, and the values have the keyboard inside `range()`.
    await expect(editor(page).getByTestId("editor-lines")).toContainText("j");
    await expect(list(page)).toBeVisible();
    await page.screenshot({ path: shot("editor-loop"), animations: "disabled" });
  });

  test("setting an item", async ({ page }) => {
    await insert(page, "assign");
    await page.keyboard.type("nums[");
    await expect(editor(page).getByTestId("editor-lines")).toContainText("nums[");
    await page.screenshot({ path: shot("editor-item"), animations: "disabled" });
  });

  test("a list method's receiver", async ({ page }) => {
    await insert(page, "method:insert");
    // The list's field offers only the variables that hold a list.
    await expect(list(page).locator("[data-row]")).toHaveText([/nums/]);
    await page.screenshot({ path: shot("editor-receiver"), animations: "disabled" });
  });

  test("a list method's line", async ({ page }) => {
    await insert(page, "method:insert");
    await page.keyboard.type("nums");
    await page.keyboard.press("Enter");
    await page.keyboard.type("0");
    await page.keyboard.press("Tab");
    await page.keyboard.type("i");
    await expect(editor(page).locator("[data-value-line]").last()).toHaveValue("i");
    await page.screenshot({ path: shot("editor-method"), animations: "disabled" });
  });
});
