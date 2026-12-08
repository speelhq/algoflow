// Playground programs, their page, running one, persistence, Export and Import, and Open in Playground.
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import {
  createStoredProgram,
  seedPlayground,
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
  await seedPlayground(page, { [id]: { edited: 0 } });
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
  await seedPlayground(page, { [id]: { edited: 0 } });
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

test("Variables opens a list inside a list one level at a time, and writes a text on one line", async ({
  page,
}) => {
  const id = "play-nested000001";
  const num = (key: string, value: number) => ({
    id: `nst-num${key}-001`,
    type: "num",
    value,
    float: false,
    raw: String(value),
  });
  const list = (key: string, items: unknown[]) => ({
    id: `nst-lst${key}-001`,
    type: "list",
    items,
  });
  const grid = {
    id: "nst-asgn-001",
    type: "assign",
    target: { id: "nst-targ-001", type: "var", name: "grid" },
    value: list("0", [
      list("1", [num("1", 1), num("2", 9)]),
      list("2", [num("3", 3), list("3", [num("4", 4), num("5", 5)])]),
    ]),
  };
  const text = {
    id: "nst-asgn-002",
    type: "assign",
    target: { id: "nst-targ-002", type: "var", name: "s" },
    value: { id: "nst-text-001", type: "str", value: 'say "hi"\nbye' },
  };
  const long = {
    id: "nst-asgn-003",
    type: "assign",
    target: { id: "nst-targ-003", type: "var", name: "line" },
    value: { id: "nst-text-002", type: "str", value: "a long line of words ".repeat(4) },
  };
  await seedProgram(page, id, { ...createStoredProgram([grid, text, long]), title: "Nested" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await page.getByRole("button", { name: "Run", exact: true }).click();
  await expect(page.getByTestId("narration")).toHaveText(/Finished in/);
  await expect(page.getByTestId("variable")).toHaveText([
    "grid ← [[1, 9], [3, [4, 5]]]",
    's ← "say \\"hi\\"\\nbye"',
    /^line ← "a long line/,
  ]);
  // A row wider than the panel stays one line, cut at the panel's edge with an ellipsis.
  const cut = page.getByTestId("variable").nth(2);
  expect((await cut.boundingBox())?.height).toBe(32);
  expect(
    await cut
      .locator(":scope > span")
      .last()
      .evaluate((written) => ({
        overflows: written.scrollWidth > written.clientWidth,
        ellipsis: getComputedStyle(written).textOverflow,
      })),
  ).toEqual({ overflows: true, ellipsis: "ellipsis" });
  const items = page.getByTestId("variable-item");
  await page.getByRole("button", { name: "Items of grid" }).click();
  await expect(items).toHaveText(["0: [1, 9]", "1: [3, [4, 5]]"]);
  await page.getByRole("button", { name: "Items of grid[1]" }).click();
  await expect(items).toHaveText(["0: [1, 9]", "1: [3, [4, 5]]", "0: 3", "1: [4, 5]"]);
  await expect(page.getByRole("button", { name: "Items of grid[1][1]" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );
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
  expect(JSON.parse(exported)).toMatchObject({ version: 2, title: "Squares", main: [] });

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
  await seedPlayground(page, { [id]: { edited: 0 } });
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
  expect(JSON.parse(stored ?? "null")).toMatchObject({ main: [] });
});

test("a program deleted in another page is left for the Playground and stays deleted", async ({
  context,
  page,
}) => {
  const id = "play-deleteother1";
  await seedProgram(page, id, { ...createStoredProgram([]), title: "Doomed" });
  await seedPlayground(page, { [id]: { edited: 0 } });
  await page.goto(`/#/play/${id}`);
  await expect(page.getByTestId("program-title")).toHaveValue("Doomed");
  const other = await context.newPage();
  await other.goto("/#/play");
  await other.getByTestId("playground-row").getByRole("button", { name: "Delete" }).click();
  await other.getByTestId("delete-dialog").getByRole("button", { name: "Delete" }).click();
  await expect(other.getByTestId("playground-row")).toHaveCount(0);
  await expect(page.getByTestId("playground")).toBeVisible();
  await expect(page.getByTestId("playground-row")).toHaveCount(0);
  await other.reload();
  await expect(other.getByTestId("playground-row")).toHaveCount(0);
  const stored = await page.evaluate((key) => localStorage.getItem(key), `algoflow:program:${id}`);
  expect(stored).toBeNull();
});
