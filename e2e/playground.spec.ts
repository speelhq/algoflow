// Playground programs, their page, running one, persistence, Export and Import, and Open in Playground.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  createBubbleSortProgram,
  createNum,
  createStoredProgram,
  seedProgram,
  seedProgress,
  readSolution,
} from "./seed";

test.beforeEach(async ({ page }) => {
  await seedProgress(page, {});
});

test("New opens an empty program that keeps its title and is listed", async ({ page }) => {
  await page.goto("/#/play");
  await expect(page.getByTestId("playground")).toContainText("No programs yet");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await expect(page).toHaveURL(/#\/play\/play-/);
  await expect(page.getByTestId("program-title")).toHaveValue("Untitled");
  await expect(page.getByRole("link", { name: "← Playground" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Submit" })).toHaveCount(0);
  await expect(page.getByTestId("tab-problem")).toHaveCount(0);
  await expect(page.getByTestId("tab-result")).toHaveAttribute("aria-selected", "true");
  await expect(page.getByTestId("input-chart-node")).toHaveCount(0);
  await page.getByTestId("program-title").fill("Squares");
  await expect(page).toHaveTitle("Squares — AlgoFlow");
  await page.reload();
  await expect(page.getByTestId("program-title")).toHaveValue("Squares");
  await page.getByRole("link", { name: "← Playground" }).click();
  await expect(page.getByTestId("playground-row")).toHaveCount(1);
  await expect(page.getByTestId("playground-row")).toContainText("Squares");
});

test("a Playground program runs to its output, with no case selector and no Expected", async ({
  page,
}) => {
  const id = "play-sayhello0001";
  const say = {
    id: "pgr-prnt-001",
    type: "print",
    args: [{ id: "pgr-text-001", type: "str", value: "hi" }],
  };
  await seedProgram(page, id, { ...createStoredProgram([say]), title: "Say hi" });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  await expect(page.getByTestId("output-row")).toHaveText(["hi"]);
  await expect(page.getByTestId("case-selector")).toHaveCount(0);
  await expect(page.getByTestId("result-rows")).not.toContainText("Expected");
});

test("a text's two spaces stay in the narration and in Variables", async ({ page }) => {
  const id = "play-spaces000001";
  const assign = {
    id: "spc-asgn-001",
    type: "assign",
    target: { id: "spc-targ-001", type: "var", name: "s" },
    value: { id: "spc-text-001", type: "str", value: "a  b" },
  };
  const say = {
    id: "spc-prnt-001",
    type: "print",
    args: [{ id: "spc-name-001", type: "var", name: "s" }],
  };
  await seedProgram(page, id, { ...createStoredProgram([assign, say]), title: "Spaces" });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  // Back from the end shows the assignment, because the print is the last step.
  await page.keyboard.press("ArrowLeft");
  // A regular expression, because a string would be compared with its spaces collapsed.
  await expect(page.getByTestId("narration")).toHaveText(/^s is now "a {2}b"$/, {
    useInnerText: true,
  });
  await expect(page.getByTestId("variables")).toHaveText(/^s ← "a {2}b"$/, { useInnerText: true });
});

test("Variables writes each variable on one row and opens a list's items one level at a time", async ({
  page,
}) => {
  const id = "play-variables001";
  const grid = {
    id: "var-asgn-001",
    type: "assign",
    target: { id: "var-targ-001", type: "var", name: "grid" },
    value: {
      id: "var-list-001",
      type: "list",
      items: [
        {
          id: "var-list-002",
          type: "list",
          items: [createNum("var-num0-001", 1), createNum("var-num0-002", 9)],
        },
        {
          id: "var-list-003",
          type: "list",
          items: [createNum("var-num0-003", 3), createNum("var-num0-004", 4)],
        },
      ],
    },
  };
  const n = {
    id: "var-asgn-002",
    type: "assign",
    target: { id: "var-targ-002", type: "var", name: "n" },
    value: createNum("var-num0-005", 2),
  };
  await seedProgram(page, id, { ...createStoredProgram([grid, n]), title: "Grid" });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  const variables = page.getByTestId("variables");
  await expect(variables.getByTestId("variable-row")).toHaveText([
    "grid ← [[1, 9], [3, 4]]",
    "n ← 2",
  ]);
  await expect(variables.getByTestId("item-line")).toHaveCount(0);

  await page.getByRole("button", { name: "Show the items of grid", exact: true }).click();
  await expect(variables.getByRole("listitem")).toHaveText([
    "grid ← [[1, 9], [3, 4]]",
    "0: [1, 9]",
    "1: [3, 4]",
    "n ← 2",
  ]);
  await page.getByRole("button", { name: "Show the items of grid[1]", exact: true }).click();
  await expect(variables.getByRole("listitem")).toHaveText([
    "grid ← [[1, 9], [3, 4]]",
    "0: [1, 9]",
    "1: [3, 4]",
    "0: 3",
    "1: 4",
    "n ← 2",
  ]);
  await expect(page.getByRole("button", { name: "Show the items of grid[1]" })).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  // The rows stay open on another run, until the learner closes them.
  await page.getByRole("button", { name: "Replay", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  await expect(variables.getByTestId("item-line")).toHaveCount(4);
  await page.getByRole("button", { name: "Show the items of grid", exact: true }).click();
  await expect(variables.getByRole("listitem")).toHaveText(["grid ← [[1, 9], [3, 4]]", "n ← 2"]);
});

test("Variables lights the places that each step read in blue and wrote in orange", async ({
  page,
}) => {
  const id = "play-highlight001";
  await seedProgram(page, id, { ...createBubbleSortProgram(), title: "Bubble sort" });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await page.getByRole("button", { name: "Pause", exact: true }).click();
  await page.getByTestId("position").getByRole("slider").focus();
  await page.keyboard.press("Home");
  const variables = page.getByTestId("variables");
  const row = (name: string) => variables.getByTestId("variable-row").filter({ hasText: name });
  const items = variables.getByTestId("item-line");

  // `nums ← [3, 1, 2]` assigns `nums`.
  await page.getByRole("button", { name: "Step", exact: true }).click();
  await expect(row("nums")).toHaveAttribute("data-highlight", "write");

  // `nums[j] > nums[j + 1]` reads two items: the closed row lights, and then each item's line.
  await page.locator('[data-block="bbl-ifgt-001"][data-part="cond"]').click();
  await page.getByRole("button", { name: "Skip", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText("3 > 1 ? Yes");
  await expect(row("nums")).toHaveAttribute("data-highlight", "read");
  await expect(row("n ←")).not.toHaveAttribute("data-highlight");
  // Once the step's 300 ms are over (`views.md`, Highlight), opening the row lights nothing anew.
  await expect.poll(() => variables.evaluate((list) => list.getAnimations().length)).toBe(0);
  await page.getByRole("button", { name: "Show the items of nums", exact: true }).click();
  await expect(row("nums")).not.toHaveAttribute("data-highlight");
  await expect(items.nth(0)).toHaveAttribute("data-highlight", "read");
  await expect(items.nth(1)).toHaveAttribute("data-highlight", "read");
  await expect(items.nth(2)).not.toHaveAttribute("data-highlight");
  const tint = items.nth(0).getByTestId("highlight");
  expect(await tint.evaluate((span) => getComputedStyle(span).opacity)).toBe("0");
  // Only the line's text lights, and 4 px past each end of it (`docs/design/README.md`, Looks).
  const [left, right] = await tint.evaluate((span) => {
    const lit = span.getBoundingClientRect();
    const text = span.nextElementSibling!.getBoundingClientRect();
    return [lit.left - text.left, lit.right - text.right];
  });
  expect(left).toBeCloseTo(-4, 0);
  expect(right).toBeCloseTo(4, 0);

  // The swap sets both items.
  await page.getByRole("button", { name: "Step", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText("Swapped nums[0] and nums[1]");
  await expect(items).toHaveText(["0: 1", "1: 3", "2: 2"]);
  await expect(items.nth(0)).toHaveAttribute("data-highlight", "write");
  await expect(items.nth(1)).toHaveAttribute("data-highlight", "write");
  await expect(items.nth(2)).not.toHaveAttribute("data-highlight");
});

test("Delete asks first and then removes the program", async ({ page }) => {
  await page.goto("/#/play");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByTestId("program-title").fill("My loop");
  await page.getByRole("link", { name: "← Playground" }).click();
  // A long fade keeps the closing dialog on screen long enough to read its title.
  await page.addStyleTag({
    content: "[data-slot=dialog-content][data-closed] { animation-duration: 2s !important; }",
  });
  const closing = page.locator("[data-testid=delete-dialog][data-closed]");
  await page.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByTestId("delete-dialog")).toContainText("Delete “My loop”?");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(closing).toContainText("Delete “My loop”?");
  await expect(closing).toHaveCount(0);
  await expect(page.getByTestId("playground-row")).toHaveCount(1);
  await page.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  await page.getByTestId("delete-dialog").getByRole("button", { name: "Delete" }).click();
  await expect(closing).toContainText("Delete “My loop”?");
  await expect(page.getByTestId("playground-row")).toHaveCount(0);
});

test("Export writes the program, and Import adds it back and opens it; a bad file adds nothing", async ({
  page,
}) => {
  await page.goto("/#/play");
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.getByTestId("program-title").fill("Squares");
  const exportedFrom = page.url();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export" }).click();
  const file = await downloading;
  expect(file.suggestedFilename()).toBe("Squares.algoflow.json");
  const text = await (await file.createReadStream()).toArray();
  const exported = Buffer.concat(text).toString("utf8");
  expect(JSON.parse(exported)).toMatchObject({ version: 1, title: "Squares", main: [] });

  await page.getByRole("link", { name: "← Playground" }).click();
  await page.getByTestId("import-file").setInputFiles({
    name: "Squares.algoflow.json",
    mimeType: "application/json",
    buffer: Buffer.from(exported),
  });
  await expect(page).toHaveURL(/#\/play\/play-/);
  expect(page.url()).not.toBe(exportedFrom);
  await expect(page.getByTestId("program-title")).toHaveValue("Squares");
  await page.getByRole("link", { name: "← Playground" }).click();
  await expect(page.getByTestId("playground-row")).toHaveCount(2);
  await page.getByTestId("import-file").setInputFiles({
    name: "bad.json",
    mimeType: "application/json",
    buffer: Buffer.from("{not a program"),
  });
  await expect(page.getByRole("alert")).toContainText("not an AlgoFlow program");
  await expect(page.getByTestId("playground-row")).toHaveCount(2);
});

test("a Playground route the Playground does not list shows the Playground", async ({ page }) => {
  await page.goto("/#/play/play-zzzzzzzzzzzz");
  await expect(page.getByTestId("playground")).toBeVisible();
});

test("Open in Playground carries the inputs as assignments, and its ⋯ holds Help alone", async ({
  page,
}) => {
  await seedProgram(page, "fizzbuzz", readSolution("fizzbuzz"));
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Open in Playground" }).click();
  await expect(page).toHaveURL(/#\/play\/play-/);
  await expect(page.getByTestId("program-title")).toHaveValue("FizzBuzz");
  await expect(page.getByTestId("chart")).toContainText("n ← 15");

  await page.getByRole("button", { name: "More" }).click();
  await expect(page.getByRole("menuitem")).toHaveText(["Help"]);
});

test("an edit on a problem is saved and restored on reload", async ({ page }) => {
  await page.goto("/#/p/fizzbuzz");
  await page.getByRole("button", { name: "Add your first block" }).click();
  await page.getByTestId("block-menu").locator('[data-entry="print"]').click();
  await expect(page.getByTestId("chart")).toContainText("print()");
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("algoflow:program:fizzbuzz")))
    .toContain('"type":"print"');
  await page.reload();
  await expect(page.getByTestId("chart")).toContainText("print()");
});

test("edits made in two pages of one program are both kept", async ({ context, page }) => {
  const id = "play-twopages0001";
  const say = (n: number) => ({
    id: `two-prnt-00${n}`,
    type: "print",
    args: [{ id: `two-text-00${n}`, type: "str", value: `line ${n}` }],
  });
  await seedProgram(page, id, { ...createStoredProgram([say(1), say(2)]), title: "Two" });
  await page.goto(`/#/play/${id}`);
  const other = await context.newPage();
  await other.goto(`/#/play/${id}`);
  const remove = async (on: Page, node: string) => {
    await on
      .locator(`[data-block="${node}"][data-part="stmt"]`)
      .click({ position: { x: 8, y: 20 } });
    await on.keyboard.press("Enter");
    await on.keyboard.press("Delete");
    await expect(on.locator(`[data-block="${node}"][data-part="stmt"]`)).toHaveCount(0);
  };
  await remove(page, "two-prnt-001");
  await expect(other.locator('[data-block="two-prnt-001"][data-part="stmt"]')).toHaveCount(0);
  await remove(other, "two-prnt-002");
  await expect(page.locator('[data-block="two-prnt-002"][data-part="stmt"]')).toHaveCount(0);
  const stored = await page.evaluate((key) => localStorage.getItem(key), `algoflow:program:${id}`);
  expect(JSON.parse(stored ?? "null")).toMatchObject({ program: { main: [] } });
});

test("a program deleted in another page is left for the Playground and stays deleted", async ({
  context,
  page,
}) => {
  const id = "play-deleteother1";
  await seedProgram(page, id, { ...createStoredProgram([]), title: "Doomed" });
  await page.goto(`/#/play/${id}`);
  await expect(page.getByTestId("program-title")).toHaveValue("Doomed");
  const other = await context.newPage();
  await other.goto("/#/play");
  await other.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  await other.getByTestId("delete-dialog").getByRole("button", { name: "Delete" }).click();
  await expect(other.getByTestId("playground-row")).toHaveCount(0);
  await expect(page.getByTestId("playground")).toBeVisible();
  await expect(page).toHaveURL(/#\/play$/);
  await expect(page.getByTestId("playground-row")).toHaveCount(0);
  await other.reload();
  await expect(other.getByTestId("playground-row")).toHaveCount(0);
  const stored = await page.evaluate((key) => localStorage.getItem(key), `algoflow:program:${id}`);
  expect(stored).toBeNull();
});

test("a program edited in one page and deleted in another before its save stays deleted", async ({
  context,
  page,
}) => {
  const id = "play-revive000001";
  const key = `algoflow:program:${id}`;
  await seedProgram(page, id, { ...createStoredProgram([]), title: "Doomed" });
  await page.goto(`/#/play/${id}`);
  const title = page.getByTestId("program-title");
  await expect(title).toHaveValue("Doomed");
  const other = await context.newPage();
  await other.goto("/#/play");
  await other.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  const remove = other.getByTestId("delete-dialog").getByRole("button", { name: "Delete" });
  await expect(remove).toBeVisible();
  await title.press("End");
  await title.press("!");
  // The edit still waits for its save (`language.md`, Storage), and the other page deletes within
  // milliseconds: a click through the DOM skips the checks that would let the delay pass.
  const waiting = await page.evaluate((k) => localStorage.getItem(k), key);
  expect(JSON.parse(waiting ?? "null")).toMatchObject({ program: { title: "Doomed" } });
  await remove.evaluate((button: HTMLElement) => button.click());
  await expect(page.getByTestId("playground")).toBeVisible();
  await expect(page).toHaveURL(/#\/play$/);
  await expect(page.getByTestId("playground-row")).toHaveCount(0);
  await other.reload();
  await expect(other.getByTestId("playground-row")).toHaveCount(0);
  expect(await page.evaluate((k) => localStorage.getItem(k), key)).toBeNull();
});

test("the Playground page follows the programs that another page adds, renames, and deletes", async ({
  context,
  page,
}) => {
  await seedProgram(page, "play-kept00000001", { ...createStoredProgram([]), title: "Kept" });
  await seedProgram(page, "play-gone00000001", { ...createStoredProgram([]), title: "Gone" });
  await page.goto("/#/play");
  const rows = page.getByTestId("playground-row").getByRole("link");
  await expect(rows).toHaveText(["Kept", "Gone"]);
  const other = await context.newPage();
  await other.goto("/#/play");
  await other
    .getByTestId("playground-row")
    .filter({ hasText: "Gone" })
    .getByRole("button", { name: "Delete" })
    .click();
  await other.getByTestId("delete-dialog").getByRole("button", { name: "Delete" }).click();
  await expect(rows).toHaveText(["Kept"]);
  await other.getByRole("button", { name: "New", exact: true }).click();
  await expect(rows).toHaveText(["Untitled", "Kept"]);
  await other.getByTestId("program-title").fill("Fresh");
  await expect(rows).toHaveText(["Fresh", "Kept"]);
});
