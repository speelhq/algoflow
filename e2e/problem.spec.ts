// The Problem page, its panel, and the Problem and Python tabs.
import { expect, test } from "./fixtures";
import { createNum, createStoredProgram, seedProgram, seedProgress, readSolution } from "./seed";

test.describe("Problem page", () => {
  test.beforeEach(async ({ page }) => {
    await seedProgress(page, {});
  });

  test("opens on the Problem tab with the statement, Example, and cases", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    const tab = page.getByTestId("problem-tab");
    await expect(page.getByTestId("tab-problem")).toHaveAttribute("aria-selected", "true");
    await expect(tab.getByRole("heading", { name: "FizzBuzz" })).toBeVisible();
    await expect(tab).toContainText("Easy");
    await expect(tab).toContainText("Loops");
    await expect(tab.locator("code", { hasText: "Fizz" }).first()).toBeVisible();
    const example = page.getByTestId("example");
    await expect(example).toContainText("Input n ← 15");
    await expect(example).toContainText("Buzz");
    await expect(example).toContainText("10 more lines");
    await expect(example).not.toContainText("…");
    await expect(example).not.toContainText("FizzBuzz");
    await expect(page.getByTestId("cases")).toHaveText("n ← 15 · n ← 1 · n ← 3");
  });

  test("an expected variable shows in Example as an assignment writes it", async ({ page }) => {
    await page.goto("/#/p/sum-to-n");
    await expect(page.getByTestId("example")).toContainText("total ← 55");
  });

  test("Show next hint reveals one hint per click and records the count", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    const hints = page.getByTestId("hints");
    await expect(hints).toContainText("0 of 3 shown");
    await hints.getByRole("button", { name: "Show next hint" }).click();
    await expect(hints).toContainText("1 of 3 shown");
    await expect(hints.getByRole("listitem")).toHaveCount(1);
    const stored = await page.evaluate(() => localStorage.getItem("algoflow:progress"));
    expect(JSON.parse(stored ?? "{}")).toEqual({
      fizzbuzz: { status: "attempted", hints: 1, solution: false },
    });
    for (let i = 0; i < 2; i += 1)
      await hints.getByRole("button", { name: "Show next hint" }).click();
    await expect(hints.getByRole("button", { name: "Show next hint" })).toBeDisabled();
  });

  test("Show solution is recorded", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "Show solution" }).click();
    await expect(page.getByTestId("problem-tab")).toContainText("shown in the chart");
    const stored = await page.evaluate(() => localStorage.getItem("algoflow:progress"));
    expect(JSON.parse(stored ?? "{}")).toEqual({
      fizzbuzz: { status: "attempted", hints: 0, solution: true },
    });
  });

  test("the panel collapses to a rail and the state persists", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "Collapse the panel" }).click();
    await expect(page.getByTestId("panel")).toHaveAttribute("data-collapsed");
    await expect(page.getByTestId("panel")).toHaveCSS("width", "40px");
    await page.reload();
    await page.getByRole("button", { name: "Expand the panel" }).click();
    await expect(page.getByTestId("problem-tab")).toBeVisible();
  });

  test("Export writes the program, and Import… replaces it as one undoable edit; a bad file changes nothing", async ({
    page,
  }) => {
    await page.goto("/#/p/fizzbuzz");
    const nodes = page.getByTestId("chart").locator("[data-chart-node]");
    await expect(nodes).toHaveCount(3);
    await page.getByRole("button", { name: "Show solution" }).click();
    await page.getByRole("button", { name: "Load into my program" }).click();
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export" }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe("FizzBuzz.algoflow.json");
    const exported = Buffer.concat(await (await file.createReadStream()).toArray());
    expect(JSON.parse(exported.toString("utf8"))).toMatchObject({
      title: "FizzBuzz",
      challengeId: "fizzbuzz",
    });

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(nodes).toHaveCount(3);
    await page.getByTestId("import-file").setInputFiles({
      name: "FizzBuzz.algoflow.json",
      mimeType: "application/json",
      buffer: exported,
    });
    await expect(page.getByTestId("chart")).toContainText("i % 15 == 0");
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(nodes).toHaveCount(3);

    await page.getByTestId("import-file").setInputFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("{not a program"),
    });
    await expect(page.getByTestId("import-failed")).toContainText("not an AlgoFlow program");
    await page.getByRole("button", { name: "OK" }).click();
    await expect(page.getByTestId("import-failed")).toHaveCount(0);
    await expect(nodes).toHaveCount(3);
  });

  test("⋯ opens Help", async ({ page }) => {
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("menuitem", { name: "Help" }).click();
    await expect(page.getByTestId("help")).toBeVisible();
  });
});

test.describe("Python tab", () => {
  test("shows the stored program as numbered, colored lines and selects a node on click", async ({
    page,
  }) => {
    await seedProgress(page, {});
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    await page.getByTestId("tab-python").click();
    const lines = page.getByTestId("python-line");
    await expect(lines.first()).toHaveText("1n = 15");
    await expect(lines.nth(1)).toHaveText("2for i in range(1, n + 1):");
    await expect(lines.nth(1).locator('[data-token="keyword"]').first()).toHaveText("for");
    await lines.nth(3).click();
    await expect(lines.nth(3)).toHaveAttribute("data-selected", "true");
    await expect(lines.nth(1)).not.toHaveAttribute("data-selected");
  });

  test("shows the solution's code while the solution is shown, linked to its chart", async ({
    page,
  }) => {
    await seedProgress(page, {});
    await page.goto("/#/p/fizzbuzz");
    await page.getByRole("button", { name: "Show solution" }).click();
    await page.getByTestId("tab-python").click();
    const lines = page.getByTestId("python-line");
    await expect(lines.nth(1)).toHaveText("2for i in range(1, n + 1):");
    const fizz = lines.filter({ hasText: 'print("Fizz")' });
    await fizz.hover();
    await expect(
      page.locator('[data-block="fzb-prfz-001"][data-part="stmt"] [data-shape]').first(),
    ).toHaveCSS("stroke-dasharray", "4px, 3px");
    // The solution is read-only, so a click selects nothing.
    await fizz.click();
    await expect(page.locator('[data-testid="python-line"][data-selected]')).toHaveCount(0);
  });

  test("hovering a chart node lights its lines, and the selected and current lines scroll into view", async ({
    page,
  }) => {
    // Sixty prints, `print(1)` to `print(60)`, under the line of the input `name`.
    const prints = Array.from({ length: 60 }, (_, i) => {
      const n = String(i + 1).padStart(2, "0");
      return { id: `lng-pr${n}-001`, type: "print", args: [createNum(`lng-nm${n}-001`, i + 1)] };
    });
    await seedProgress(page, {});
    await seedProgram(page, "hello", createStoredProgram(prints));
    await page.goto("/#/p/hello");
    await page.getByTestId("tab-python").click();
    const lines = page.getByTestId("python-line");
    const block = (n: string) => page.locator(`[data-block="lng-pr${n}-001"][data-part="stmt"]`);

    await block("03").hover();
    await expect(page.locator('[data-testid="python-line"][data-lit]')).toHaveText("4print(3)");
    await page.getByRole("button", { name: "Copy", exact: true }).hover();
    await expect(page.locator('[data-testid="python-line"][data-lit]')).toHaveCount(0);

    await block("56").click();
    const selected = page.locator('[data-testid="python-line"][data-selected]');
    await expect(selected).toHaveText("57print(56)");
    await expect(selected).toBeInViewport();
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Run", exact: true }).click();
    await expect(page.getByTestId("position")).toBeVisible();
    await page.getByRole("button", { name: "Pause", exact: true }).click();
    // A run opens the Result tab.
    await page.getByTestId("tab-python").click();
    await lines.first().scrollIntoViewIfNeeded();
    await expect(lines.nth(58)).not.toBeInViewport();
    await block("58").click();
    await page.getByRole("button", { name: "Skip", exact: true }).click();
    const current = page.locator('[data-testid="python-line"][data-current]');
    await expect(current).toHaveText("59print(58)");
    await expect(current).toBeInViewport();
  });

  test("Copy and Download .py give the shown file", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await seedProgress(page, {});
    await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
    await page.goto("/#/p/fizzbuzz");
    await page.getByTestId("tab-python").click();
    await page.getByRole("button", { name: "Copy", exact: true }).click();
    const readClipboard = () => page.evaluate(() => navigator.clipboard.readText());
    await expect.poll(readClipboard).toMatch(/^n = 15\nfor i in range\(1, n \+ 1\):\n/);
    const downloading = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download .py" }).click();
    const file = await downloading;
    expect(file.suggestedFilename()).toBe("main.py");
    const chunks = await (await file.createReadStream()).toArray();
    expect(Buffer.concat(chunks).toString("utf8")).toBe(await readClipboard());
  });
});
